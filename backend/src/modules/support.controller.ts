import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../core/database/prisma.service';
import { validateChatAttachment } from './chat/chat-attachment.utils';

type Actor = { id: string; role: string };
const staff = (u: Actor) => ['SYSTEM_MANAGER', 'SYSTEM_ADMIN'].includes(u.role);
const scope = (u: Actor) => (staff(u) ? {} : { ownerId: u.id });
const upload = FileInterceptor('file', {
  limits: { fileSize: 20 * 1024 * 1024, files: 1, fields: 3, fieldSize: 12000 },
});
function content(input: unknown, file?: Express.Multer.File) {
  const body = typeof input === 'string' ? input.trim() : '';
  if ((!body && !file) || body.length > 2000)
    throw new BadRequestException(
      'Nhập nội dung tối đa 2.000 ký tự hoặc chọn tệp.',
    );
  if (!file) return { body };
  if (
    validateChatAttachment(file) === 'DOCUMENT' ||
    !['image/jpeg', 'image/png', 'video/mp4', 'video/webm'].includes(
      file.mimetype,
    )
  )
    throw new BadRequestException('Chỉ nhận JPG, PNG, MP4 hoặc WebM.');
  return { body, media: new Uint8Array(file.buffer), mime: file.mimetype };
}

@UseGuards(JwtAuthGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly db: PrismaService) {}

  @Get()
  async list(@CurrentUser() user: Actor, @Query('cursor') cursor?: string) {
    if (cursor && !/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(cursor))
      throw new BadRequestException();
    return this.db.supportCase.findMany({
      where: scope(user),
      take: 31,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
      select: {
        id: true,
        subject: true,
        status: true,
        updatedAt: true,
        owner: { select: { fullName: true } },
      },
    });
  }

  @Post()
  @UseInterceptors(upload)
  create(
    @CurrentUser() user: Actor,
    @Body('subject') title: unknown,
    @Body('body') text: unknown,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (staff(user)) throw new ForbiddenException();
    const subject = typeof title === 'string' ? title.trim() : '';
    if (!subject || subject.length > 120)
      throw new BadRequestException('Vui lòng nhập tiêu đề tối đa 120 ký tự.');
    return this.db.supportCase.create({
      data: {
        ownerId: user.id,
        subject,
        events: {
          create: { senderId: user.id, ...content(text, file), status: 'OPEN' },
        },
      },
      select: { id: true },
    });
  }

  @Get('media/:id')
  async media(
    @CurrentUser() user: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const event = await this.db.supportEvent.findFirst({
      where: { id, ticket: scope(user) },
      select: { media: true, mime: true },
    });
    if (!event?.media) throw new NotFoundException();
    return Buffer.from(event.media).toString('base64');
  }

  @Get(':id')
  async detail(
    @CurrentUser() user: Actor,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const ticket = await this.db.supportCase.findFirst({
      where: { id, ...scope(user) },
      include: {
        events: {
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            body: true,
            status: true,
            mime: true,
            createdAt: true,
            senderId: true,
            sender: { select: { fullName: true } },
          },
        },
      },
    });
    if (!ticket) throw new NotFoundException();
    return ticket;
  }

  @Post(':id')
  @UseInterceptors(upload)
  reply(
    @CurrentUser() user: Actor,
    @Param('id', ParseUUIDPipe) id: string,
    @Body('body') text: unknown,
    @Body('status') status?: string,
    @UploadedFile() file?: Express.Multer.File,
  ) {
    if (status && !staff(user)) throw new ForbiddenException();
    if (status && !['ACTIVE', 'DONE'].includes(status))
      throw new BadRequestException();
    const payload =
      status && !text && !file ? { body: '' } : content(text, file);
    return this.db.$transaction(async (tx) => {
      const ticket = await tx.supportCase.findFirst({
        where: { id, ...scope(user) },
      });
      if (!ticket) throw new NotFoundException();
      if (ticket.status === 'DONE' || (status && status === ticket.status))
        throw new ConflictException('Trạng thái đã thay đổi.');
      const next = status || (staff(user) ? 'ACTIVE' : ticket.status);
      const result = await tx.supportCase.updateMany({
        where: { id, status: ticket.status },
        data: { updatedAt: new Date(), status: next },
      });
      if (!result.count)
        throw new ConflictException('Vui lòng tải lại yêu cầu.');
      return tx.supportEvent.create({
        data: {
          caseId: id,
          senderId: user.id,
          ...payload,
          status: next !== ticket.status ? next : null,
        },
        select: { id: true },
      });
    });
  }
}
