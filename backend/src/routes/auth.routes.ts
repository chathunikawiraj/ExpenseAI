
import { Router } from "express";
import type { RequestHandler } from 'express';
import multer from 'multer';
import {
  completePasswordReset,
  forgotPassword,
  login,
  logout,
  me,
  refresh,
  register,
  resendVerification,
  updateProfile,
  verify,
  changePassword,
  deleteAccount,
  deleteAvatar,
  updateAvatar,
} from "../controllers/auth.controller";
import { authenticate } from "../middleware/auth.middleware";
import { validateBody } from "../middleware/validate.middleware";
import {
  emailOnlySchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  updateProfileSchema,
  verifyEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
} from "../validators/auth.validator";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";

const router = Router();
const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 0, parts: 1 },
});

const parseAvatarUpload: RequestHandler = (req, res, next) => {
  avatarUpload.single('avatar')(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      res.status(tooLarge ? 413 : 400).json({
        error: tooLarge ? 'Profile picture exceeds the 5 MB limit.' : 'Invalid profile picture upload.',
        code: tooLarge ? 'PROFILE_IMAGE_TOO_LARGE' : 'INVALID_PROFILE_IMAGE_UPLOAD',
      });
      return;
    }
    next(error);
  });
};

const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: env.NODE_ENV === "production" ? 5 : 100,
  message: {
    success: false,
    message: "Too many requests. Please try again later.",
  },
});

router.post("/register", authLimiter, validateBody(registerSchema), register);
router.post("/verify-email", authLimiter, validateBody(verifyEmailSchema), verify);
router.post("/resend-verification", authLimiter, validateBody(emailOnlySchema), resendVerification);
router.post("/login", authLimiter, validateBody(loginSchema), login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/forgot-password", authLimiter, validateBody(emailOnlySchema), forgotPassword);
router.post("/reset-password", authLimiter, validateBody(resetPasswordSchema), completePasswordReset);
router.get("/me", authenticate, me);
router.put("/profile", authenticate, validateBody(updateProfileSchema), updateProfile);
router.put('/profile/avatar', authenticate, authLimiter, parseAvatarUpload, updateAvatar);
router.delete('/profile/avatar', authenticate, authLimiter, deleteAvatar);
router.put("/password", authenticate, validateBody(changePasswordSchema), changePassword);
router.delete("/account", authenticate, validateBody(deleteAccountSchema), deleteAccount);

export default router;
