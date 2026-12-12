import multer from 'multer';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'path';

// Render deployments do not include the ignored server/uploads directory.
// Uploads only live long enough to be sent to Cloudinary, so use the writable
// OS temporary directory rather than relying on a project-relative folder.
export const uploadTempDirectory = tmpdir();

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadTempDirectory);
  },

  filename: (req, file, cb) => {
    const uniqueName = randomUUID() + path.extname(file.originalname).toLowerCase();
    cb(null, uniqueName);
  },
});

const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Only JPG, PNG and WEBP images are allowed.'));
    }
  },
});

export default upload;
