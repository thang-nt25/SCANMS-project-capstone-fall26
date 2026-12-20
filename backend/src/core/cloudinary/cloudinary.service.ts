import { Injectable, BadRequestException, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  v2 as cloudinary,
  UploadApiResponse,
  UploadApiErrorResponse,
} from 'cloudinary';
import { Readable } from 'stream';

export interface CloudinaryUploadResult {
  publicId: string;
  url: string;
  secureUrl: string;
  format: string;
  bytes: number;
  resourceType: string;
  width?: number;
  height?: number;
  duration?: number;
}

@Injectable()
export class CloudinaryService implements OnModuleInit {
  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const cloudName =
      this.configService.get<string>('CLOUDINARY_CLOUD_NAME') ||
      process.env.CLOUDINARY_CLOUD_NAME;
    const apiKey =
      this.configService.get<string>('CLOUDINARY_API_KEY') ||
      process.env.CLOUDINARY_API_KEY;
    const apiSecret =
      this.configService.get<string>('CLOUDINARY_API_SECRET') ||
      process.env.CLOUDINARY_API_SECRET;

    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
  }

  /**
   * Tải ảnh lên Cloudinary (hỗ trợ JPG, PNG, WEBP, GIF, SVG)
   */
  async uploadImage(
    file: Express.Multer.File,
    folder: string = 'influxnet/images',
    access: 'upload' | 'authenticated' = 'upload',
  ): Promise<CloudinaryUploadResult> {
    if (!file) {
      throw new BadRequestException('Không tìm thấy file ảnh để tải lên');
    }

    // Kiểm tra định dạng file
    if (!file.mimetype.startsWith('image/')) {
      throw new BadRequestException(
        'Định dạng file không hợp lệ, chỉ chấp nhận file ảnh',
      );
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          type: access,
        },
        (
          error: UploadApiErrorResponse | undefined,
          result: UploadApiResponse | undefined,
        ) => {
          if (error) return reject(new BadRequestException(error.message));
          if (!result)
            return reject(
              new BadRequestException('Lỗi tải ảnh lên Cloudinary'),
            );

          resolve({
            publicId: result.public_id,
            url: result.url,
            secureUrl: result.secure_url,
            format: result.format,
            bytes: result.bytes,
            resourceType: result.resource_type,
            width: result.width,
            height: result.height,
          });
        },
      );

      Readable.from(file.buffer).pipe(uploadStream);
    });
  }

  /**
   * Tải video lên Cloudinary (hỗ trợ MP4, MOV, WEBM)
   */
  async uploadVideo(
    file: Express.Multer.File,
    folder: string = 'influxnet/videos',
  ): Promise<CloudinaryUploadResult> {
    if (!file) {
      throw new BadRequestException('Không tìm thấy file video để tải lên');
    }

    if (!file.mimetype.startsWith('video/')) {
      throw new BadRequestException(
        'Định dạng file không hợp lệ, chỉ chấp nhận file video',
      );
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'video',
          chunk_size: 6000000, // 6MB chunk cho video lớn
        },
        (
          error: UploadApiErrorResponse | undefined,
          result: UploadApiResponse | undefined,
        ) => {
          if (error) return reject(new BadRequestException(error.message));
          if (!result)
            return reject(
              new BadRequestException('Lỗi tải video lên Cloudinary'),
            );

          resolve({
            publicId: result.public_id,
            url: result.url,
            secureUrl: result.secure_url,
            format: result.format,
            bytes: result.bytes,
            resourceType: result.resource_type,
            duration: result.duration,
            width: result.width,
            height: result.height,
          });
        },
      );

      Readable.from(file.buffer).pipe(uploadStream);
    });
  }

  /** Upload a chat document as a raw Cloudinary asset. */
  async uploadDocument(
    file: Express.Multer.File,
    folder: string = 'scanms/chat/documents',
  ): Promise<CloudinaryUploadResult> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Không tìm thấy tài liệu để tải lên');
    }

    return new Promise((resolve, reject) => {
      const uploadStream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'raw',
          filename_override: file.originalname,
          use_filename: true,
          unique_filename: true,
        },
        (
          error: UploadApiErrorResponse | undefined,
          result: UploadApiResponse | undefined,
        ) => {
          if (error) return reject(new BadRequestException(error.message));
          if (!result)
            return reject(
              new BadRequestException('Lỗi tải tài liệu lên Cloudinary'),
            );

          resolve({
            publicId: result.public_id,
            url: result.url,
            secureUrl: result.secure_url,
            format: result.format,
            bytes: result.bytes,
            resourceType: result.resource_type,
          });
        },
      );

      Readable.from(file.buffer).pipe(uploadStream);
    });
  }

  /**
   * Xóa file khỏi Cloudinary theo publicId
   */
  authenticatedImageUrl(publicId: string, format: string): string {
    return cloudinary.url(publicId, { resource_type: 'image', type: 'authenticated', sign_url: true, secure: true, format });
  }

  async deleteFile(
    publicId: string,
    resourceType: 'image' | 'video' = 'image',
  ): Promise<{ result: string }> {
    return cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
    });
  }
}
