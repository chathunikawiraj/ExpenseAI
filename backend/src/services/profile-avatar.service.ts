import { cloudinary, cloudinaryConfigured } from '../config/cloudinary';
import prisma from '../config/database';
import { AuthError } from './auth.service';
import { validateProfileImage } from './receipt-file-validation.service';

export const uploadProfileAvatar = async (
  userId: string,
  file: Express.Multer.File,
): Promise<void> => {
  await validateProfileImage(file);
  if (!cloudinaryConfigured) {
    throw new AuthError('Profile picture storage is not configured.', 503, 'AVATAR_STORAGE_UNAVAILABLE');
  }

  const uploaded = await new Promise<{ publicId: string; url: string }>((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: 'expenseai/avatars',
        public_id: userId,
        resource_type: 'image',
        overwrite: true,
        invalidate: true,
        transformation: [{ width: 512, height: 512, crop: 'fill', gravity: 'face' }],
      },
      (error, result) => {
        if (error || !result) {
          reject(error ?? new Error('Cloudinary returned no uploaded profile picture.'));
          return;
        }
        resolve({ publicId: result.public_id, url: result.secure_url });
      }
    );
    stream.end(file.buffer);
  });

  await prisma.user.update({
    where: { id: userId },
    data: {
      avatarUrl: uploaded.url,
      avatarStorageKey: uploaded.publicId,
    },
  });
};

export const removeProfileAvatar = async (userId: string): Promise<void> => {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { avatarStorageKey: true },
  });
  if (!user) throw new AuthError('User not found.', 404, 'USER_NOT_FOUND');

  if (user.avatarStorageKey) {
    const result = await cloudinary.uploader.destroy(user.avatarStorageKey, {
      resource_type: 'image',
      invalidate: true,
    });
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error(`Cloudinary profile picture deletion failed: ${result.result}`);
    }
  }

  await prisma.user.update({
    where: { id: userId },
    data: { avatarUrl: null, avatarStorageKey: null },
  });
};
