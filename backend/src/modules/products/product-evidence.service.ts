import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import sharp from 'sharp';
import { PrismaService } from '../../core/database/prisma.service';
import { CloudinaryService } from '../../core/cloudinary/cloudinary.service';
import { managedStoreWhere } from '../../common/policies/store-access.policy';

export const PRIVATE_PROOF_MARKER = 'SCANMS_PRODUCT_EVIDENCE:UPLOAD:';
export const PRIVATE_PROOF_PATH = '/api/products/evidence/images/';
type Viewer = { id: string; role: UserRole };
type ProofMetadata = { name: string; size: number; mimeType: string; format: string; kind: 'origin' | 'label' };

@Injectable()
export class ProductEvidenceService {
  private readonly previews = new Map<string, Promise<Buffer>>();
  constructor(private readonly prisma: PrismaService, private readonly storage: CloudinaryService) {}

  private async authorize(viewer: Viewer, storeId: string) {
    if (![UserRole.SHOP_MANAGER, UserRole.SYSTEM_MANAGER, UserRole.SYSTEM_ADMIN].includes(viewer.role as any))
      throw new ForbiddenException('Bạn không có quyền xem chứng từ sản phẩm.');
    const store = await this.prisma.store.findFirst({ where: { id: storeId,
      ...(viewer.role === UserRole.SHOP_MANAGER ? managedStoreWhere(viewer.id) : { isDeleted: false }),
    }, select: { id: true } });
    if (!store) throw new ForbiddenException('Bạn không quản lý cửa hàng của chứng từ này.');
  }

  async upload(viewer: Viewer, storeId: string, kind: string, file?: Express.Multer.File) {
    await this.authorize(viewer, storeId);
    if (kind !== 'origin' && kind !== 'label') throw new BadRequestException('Nhóm minh chứng không hợp lệ.');
    if (!file?.buffer?.length || file.buffer.length > 5 * 1024 * 1024)
      throw new BadRequestException('Chọn ảnh JPG, PNG hoặc WEBP, tối đa 5 MB.');
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype))
      throw new BadRequestException('Chỉ nhận ảnh JPG, PNG hoặc WEBP.');
    let format: string;
    try {
      const image = await sharp(file.buffer, { limitInputPixels: 40_000_000 }).metadata();
      if (!['jpeg', 'png', 'webp'].includes(image.format || '') || (image.pages ?? 1) > 1) throw new Error();
      format = image.format!;
    } catch { throw new BadRequestException('Không đọc được ảnh. Vui lòng chọn ảnh hợp lệ.'); }
    const name = file.originalname.replace(/[\\/\x00-\x1f]/g, '_').slice(0, 200) || `minh-chung.${format}`;
    const metadata: ProofMetadata = { name, size: file.buffer.length, mimeType: `image/${format}`, format, kind };
    const uploaded = await this.storage.uploadImage(file, `scanms/private-product-proofs/${storeId}`, 'authenticated');
    const row = await this.prisma.mediaAsset.create({ data: {
      storeId, title: name, assetType: 'COPYWRITE_TEXT', status: 'PENDING',
      caption: PRIVATE_PROOF_MARKER + JSON.stringify(metadata), urlOrContent: uploaded.publicId,
    } });
    return { secureUrl: PRIVATE_PROOF_PATH + row.id, ...metadata };
  }

  private async read(viewer: Viewer, id: string) {
    const row = await this.prisma.mediaAsset.findUnique({ where: { id } });
    if (!row || row.isDeleted || !row.caption?.startsWith(PRIVATE_PROOF_MARKER))
      throw new NotFoundException('Không tìm thấy ảnh minh chứng.');
    await this.authorize(viewer, row.storeId);
    let metadata: ProofMetadata;
    try { metadata = JSON.parse(row.caption.slice(PRIVATE_PROOF_MARKER.length)); }
    catch { throw new NotFoundException('Không đọc được thông tin ảnh minh chứng.'); }
    return { row, metadata };
  }

  async metadata(viewer: Viewer, id: string) {
    const { metadata } = await this.read(viewer, id);
    return metadata;
  }

  async image(viewer: Viewer, id: string) {
    // Recheck ownership and deletion on every request, including cache hits.
    const { row, metadata } = await this.read(viewer, id);
    const key = JSON.stringify([id, row.urlOrContent, row.updatedAt, metadata.format]);
    let request = this.previews.get(key);
    if (!request) {
      if (this.previews.size >= 8) this.previews.delete(this.previews.keys().next().value!);
      const pending = this.download(row.urlOrContent, metadata.format);
      this.previews.set(key, pending);
      const expire = () => {
        if (this.previews.get(key) === pending) this.previews.delete(key);
      };
      pending.then(() => setTimeout(expire, 60_000).unref(), expire);
      request = pending;
    }
    return { buffer: await request, metadata };
  }

  private async download(publicId: string, format: string) {
    const url = this.storage.authenticatedImageUrl(publicId, format);
    const response = await fetch(url, { signal: AbortSignal.timeout(15_000), redirect: 'error' });
    if (!response.ok) throw new NotFoundException('Chưa lấy được ảnh minh chứng. Hãy thử lại.');
    return Buffer.from(await response.arrayBuffer());
  }
}
