import { Module } from '@nestjs/common';
import { S3Disk, StorageModule } from '@nestjs/storage';
import { FileStorage } from '../../domain/shared/application/storage/file-storage';
import { EnvModule } from '../env/env.module';
import { EnvService } from '../env/env.service';
import { DiskFileStorage } from './disk-file-storage';
import { s3DiskOptions } from './s3-disk-options';

@Module({
  imports: [
    // Um disco só (o padrão): o bucket privado dos documentos. Não é global:
    // quem precisa de arquivos importa este módulo e injeta o FileStorage.
    StorageModule.forRootAsync({
      isGlobal: false,
      imports: [EnvModule],
      inject: [EnvService],
      useFactory: (env: EnvService) => ({
        disks: {
          documents: new S3Disk(
            s3DiskOptions({
              S3_ENDPOINT: env.get('S3_ENDPOINT'),
              S3_REGION: env.get('S3_REGION'),
              S3_BUCKET: env.get('S3_BUCKET'),
              S3_ACCESS_KEY_ID: env.get('S3_ACCESS_KEY_ID'),
              S3_SECRET_ACCESS_KEY: env.get('S3_SECRET_ACCESS_KEY'),
            }),
          ),
        },
      }),
    }),
  ],
  providers: [
    // Mesmo padrão dos repositórios: a implementação é o provider, e a classe
    // abstrata do `application` aponta para ela (`useExisting`).
    DiskFileStorage,
    { provide: FileStorage, useExisting: DiskFileStorage },
  ],
  exports: [FileStorage],
})
export class FileStorageModule {}
