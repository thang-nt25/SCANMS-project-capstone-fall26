import { validateSync } from 'class-validator';
import { UpdateProductDto } from './dto/update-product.dto';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { UserRole } from '@prisma/client';
import sharp from 'sharp';
import { ProductEvidenceService, PRIVATE_PROOF_MARKER, PRIVATE_PROOF_PATH } from './product-evidence.service';
import { ProductsService } from './products.service';

describe('Private product image evidence', () => {
  const id = '12345678-1234-4234-8234-123456789abc';
  const viewer = { id: 'owner', role: UserRole.SHOP_MANAGER };
  let prisma: any;
  let storage: any;
  let service: ProductEvidenceService;
  let file: Express.Multer.File;
  beforeEach(async () => {
    prisma = { store: { findFirst: jest.fn().mockResolvedValue({id:'store'}) }, mediaAsset: {
      create: jest.fn().mockResolvedValue({id}), findUnique: jest.fn(), findMany: jest.fn().mockResolvedValue([]),
    }};
    storage = { uploadImage: jest.fn().mockResolvedValue({publicId:'private/file',secureUrl:'never-expose-provider-url'}), authenticatedImageUrl: jest.fn().mockReturnValue('https://provider.test/signed-image') };
    service = new ProductEvidenceService(prisma, storage);
    const buffer = await sharp({create:{width:2,height:2,channels:3,background:'white'}}).png().toBuffer();
    file = {buffer,originalname:'origin.png',mimetype:'image/png',size:buffer.length} as Express.Multer.File;
  });
  afterEach(() => jest.restoreAllMocks());

  it('accepts private image references but rejects arbitrary relative paths', () => {
    const dto=Object.assign(new UpdateProductDto(),{originProofImages:[PRIVATE_PROOF_PATH+id]});
    expect(validateSync(dto)).toHaveLength(0);
    dto.originProofImages=['/api/anything-else'];
    expect(validateSync(dto).some(error=>error.property==='originProofImages')).toBe(true);
  });

  it('stores authenticated images with persistent name and size, returning only an application reference', async () => {
    const result = await service.upload(viewer,'store','origin',file);
    expect(storage.uploadImage).toHaveBeenCalledWith(file,'scanms/private-product-proofs/store','authenticated');
    expect(result).toMatchObject({secureUrl:PRIVATE_PROOF_PATH+id,name:'origin.png',size:file.buffer.length,mimeType:'image/png'});
    expect(JSON.stringify(result)).not.toContain('provider');
    const data = prisma.mediaAsset.create.mock.calls[0][0].data;
    expect(JSON.parse(data.caption.slice(PRIVATE_PROOF_MARKER.length))).toMatchObject({name:'origin.png',size:file.buffer.length,kind:'origin'});
  });

  it('rejects PDF, oversized files and fake image bytes before cloud upload', async () => {
    for (const invalid of [{...file,mimetype:'application/pdf'}, {...file,buffer:Buffer.alloc(5*1024*1024+1)}, {...file,buffer:Buffer.from('not an image')}]) {
      await expect(service.upload(viewer,'store','label',invalid)).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });

  it('denies customers, collaborators and managers outside the assigned store', async () => {
    for (const role of [UserRole.CUSTOMER,UserRole.COLLABORATOR])
      await expect(service.upload({id:'external',role},'store','origin',file)).rejects.toBeInstanceOf(ForbiddenException);
    prisma.store.findFirst.mockResolvedValue(null);
    await expect(service.upload(viewer,'other-store','origin',file)).rejects.toBeInstanceOf(ForbiddenException);
    expect(storage.uploadImage).not.toHaveBeenCalled();
  });

  it('authorizes metadata and bytes before fetching protected image', async () => {
    const metadata={name:'origin.png',size:file.buffer.length,mimeType:'image/png',format:'png',kind:'origin'};
    prisma.mediaAsset.findUnique.mockResolvedValue({storeId:'store',urlOrContent:'private/file',caption:PRIVATE_PROOF_MARKER+JSON.stringify(metadata)});
    const fetchMock=jest.spyOn(globalThis,'fetch').mockResolvedValue({ok:true,arrayBuffer:async()=>file.buffer} as any);
    expect(await service.metadata(viewer,id)).toEqual(metadata);
    expect((await service.image({id:'reviewer',role:UserRole.SYSTEM_MANAGER},id)).buffer).toEqual(file.buffer);
    expect((await service.image(viewer,id)).buffer).toEqual(file.buffer);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    prisma.store.findFirst.mockResolvedValue(null);
    await expect(service.image(viewer,id)).rejects.toBeInstanceOf(ForbiddenException);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('rejects attaching another store’s private evidence reference to a product', async () => {
    const products=Object.create(ProductsService.prototype);
    products.prisma=prisma;
    await expect(products.assertPrivateEvidenceStore({originProofImages:[PRIVATE_PROOF_PATH+id]},'store')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.mediaAsset.findMany).toHaveBeenCalledWith(expect.objectContaining({where:expect.objectContaining({storeId:'store'})}));
  });
});
