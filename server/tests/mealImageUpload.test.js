import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import test from 'node:test';
import cloudinary from '../config/cloudinary.js';
import { uploadImage } from '../controllers/uploadController.js';
import { createMeal, updateMeal } from '../controllers/mealController.js';
import Meal from '../models/Meal.js';
import upload, { uploadTempDirectory } from '../middleware/uploadMiddleware.js';

const responseRecorder = () => {
  const response = { statusCode: 200, body: null };
  response.status = (code) => { response.statusCode = code; return response; };
  response.json = (body) => { response.body = body; return response; };
  return response;
};

test('Multer writes uploaded images to an absolute OS temp path', async (t) => {
  assert.equal(path.isAbsolute(uploadTempDirectory), true);
  assert.equal(fs.statSync(uploadTempDirectory).isDirectory(), true);

  const boundary = 'mealmitra-image-test-boundary';
  const body = Buffer.from(
    `--${boundary}\r\n` +
    'Content-Disposition: form-data; name="image"; filename="meal.jpg"\r\n' +
    'Content-Type: image/jpeg\r\n\r\n' +
    'mock-image-bytes\r\n' +
    `--${boundary}--\r\n`
  );
  const req = Readable.from([body]);
  req.headers = {
    'content-type': `multipart/form-data; boundary=${boundary}`,
    'content-length': String(body.length),
  };
  req.method = 'POST';
  req.url = '/api/upload';
  req.originalUrl = req.url;

  await new Promise((resolve, reject) => {
    upload.single('image')(req, {}, (error) => error ? reject(error) : resolve());
  });
  t.after(() => {
    if (req.file?.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
  });

  assert.ok(req.file);
  assert.equal(path.isAbsolute(req.file.path), true);
  assert.equal(path.dirname(req.file.path), uploadTempDirectory);
  assert.equal(fs.existsSync(req.file.path), true);
});

test('upload controller sends the temporary file to Cloudinary and removes it', async (t) => {
  const filePath = path.join(uploadTempDirectory, `mealmitra-controller-${Date.now()}.jpg`);
  fs.writeFileSync(filePath, 'mock-image-bytes');
  t.after(() => {
    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
  });

  let uploadedPath;
  let uploadOptions;
  t.mock.method(cloudinary.uploader, 'upload', async (file, options) => {
    uploadedPath = file;
    uploadOptions = options;
    return { secure_url: 'https://res.cloudinary.com/example/image/upload/meal.jpg' };
  });
  const res = responseRecorder();

  await uploadImage({ file: { path: filePath } }, res);

  assert.equal(uploadedPath, filePath);
  assert.deepEqual(uploadOptions, { folder: 'mealmitra' });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.imageUrl, 'https://res.cloudinary.com/example/image/upload/meal.jpg');
  assert.equal(fs.existsSync(filePath), false);
});

test('new meals store the Cloudinary URL returned by the upload flow', async (t) => {
  const imageUrl = 'https://res.cloudinary.com/example/image/upload/new-meal.jpg';
  let createData;
  t.mock.method(Meal, 'create', async (data) => {
    createData = data;
    return { _id: 'meal-new', ...data };
  });
  const res = responseRecorder();

  await createMeal(
    {
      user: { _id: 'chef-new' },
      body: {
        name: 'New Meal',
        cuisine: 'South Indian',
        category: 'Lunch Thalis',
        dietType: 'veg',
        images: [imageUrl],
        price: 75,
      },
    },
    res,
    (error) => { throw error; }
  );

  assert.equal(res.statusCode, 201);
  assert.deepEqual(createData.images, [imageUrl]);
  assert.deepEqual(res.body.meal.images, [imageUrl]);
});

test('editing a meal without a replacement image preserves its stored Cloudinary URL', async (t) => {
  const imageUrl = 'https://res.cloudinary.com/example/image/upload/existing-meal.jpg';
  const existingMeal = { _id: 'meal-1', chef: 'chef-1', isActive: true, images: [imageUrl] };
  let updateData;
  t.mock.method(Meal, 'findById', async () => existingMeal);
  t.mock.method(Meal, 'findByIdAndUpdate', async (_id, update) => {
    updateData = update;
    return { ...existingMeal, ...update };
  });
  const res = responseRecorder();

  await updateMeal(
    { params: { id: existingMeal._id }, user: { _id: 'chef-1' }, body: { name: 'Updated meal' } },
    res,
    (error) => { throw error; }
  );

  assert.equal(res.statusCode, 200);
  assert.equal(Object.hasOwn(updateData, 'images'), false);
  assert.deepEqual(res.body.meal.images, [imageUrl]);
});

test('editing a meal with a replacement Cloudinary URL updates its image', async (t) => {
  const existingMeal = { _id: 'meal-2', chef: 'chef-2', isActive: true, images: ['https://res.cloudinary.com/example/old.jpg'] };
  const replacementUrl = 'https://res.cloudinary.com/example/new.jpg';
  let updateData;
  t.mock.method(Meal, 'findById', async () => existingMeal);
  t.mock.method(Meal, 'findByIdAndUpdate', async (_id, update) => {
    updateData = update;
    return { ...existingMeal, ...update };
  });
  const res = responseRecorder();

  await updateMeal(
    { params: { id: existingMeal._id }, user: { _id: 'chef-2' }, body: { images: [replacementUrl] } },
    res,
    (error) => { throw error; }
  );

  assert.equal(res.statusCode, 200);
  assert.deepEqual(updateData.images, [replacementUrl]);
  assert.deepEqual(res.body.meal.images, [replacementUrl]);
});
