import { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand } from '@aws-sdk/client-s3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Validates file signatures (magic bytes) to prevent spoofed MIME uploads.
 */
export function validateFileMagicBytes(buffer, mimeType) {
  if (!buffer || buffer.length < 4) return false;
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('utf8') === '%PDF';
  }
  if (mimeType === 'image/png') {
    return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/gif') {
    const hdr = buffer.subarray(0, 4).toString('utf8');
    return hdr === 'GIF8';
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('utf8') === 'RIFF' &&
      buffer.subarray(8, 12).toString('utf8') === 'WEBP'
    );
  }
  return false;
}

function cleanEnv(val) {
  let s = String(val || '').trim();
  // Strip accidental KEY= prefix (e.g., AWS_ACCESS_KEY_ID=...)
  if (/^[A-Z][A-Z0-9_]*=/.test(s)) {
    s = s.slice(s.indexOf('=') + 1).trim();
  }
  // Strip surrounding single or double quotes
  s = s.replace(/^['"]+|['"]+$/g, '').trim();
  return s && s.toLowerCase() !== 'temp' ? s : '';
}

function cleanEndpointUrl(raw) {
  let s = cleanEnv(raw);
  if (!s) return undefined;
  const match = s.match(/https?:\/\/[^\s'"]+/i);
  if (match) s = match[0];
  else if (!/^https?:\/\//i.test(s) && s.includes('.')) s = `https://${s}`;
  try {
    new URL(s);
    return s;
  } catch {
    throw new Error(
      'Invalid S3_ENDPOINT / AWS_ENDPOINT_URL_S3 URL in Render Environment. It must look like https://...'
    );
  }
}

export function createStorageService({ billsDir } = {}) {
  const accessKeyId = cleanEnv(process.env.S3_ACCESS_KEY_ID) || cleanEnv(process.env.AWS_ACCESS_KEY_ID);
  const secretAccessKey = cleanEnv(process.env.S3_SECRET_ACCESS_KEY) || cleanEnv(process.env.AWS_SECRET_ACCESS_KEY);
  const rawEndpoint = cleanEnv(process.env.S3_ENDPOINT) || cleanEnv(process.env.AWS_ENDPOINT_URL_S3);
  let endpoint;
  let endpointError = null;
  try {
    endpoint = cleanEndpointUrl(rawEndpoint);
  } catch (err) {
    endpointError = err.message;
  }
  const region = cleanEnv(process.env.S3_REGION) || cleanEnv(process.env.AWS_REGION) || 'auto';
  const isNeonStorage = Boolean(cleanEnv(process.env.AWS_ENDPOINT_URL_S3) || (endpoint && endpoint.includes('neon')));
  const bucket = cleanEnv(process.env.S3_BUCKET) || (isNeonStorage ? 'uploads' : '');

  const provider =
    process.env.CLOUD_STORAGE_PROVIDER ||
    (bucket && accessKeyId ? 's3' : '') ||
    (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY ? 'cloudinary' : 'local');

  let s3Client = null;
  if (provider === 's3' && !endpointError && endpoint) {
    s3Client = new S3Client({
      region,
      endpoint,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
      forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true' || isNeonStorage,
    });
  }

  const assertS3Configured = () => {
    if (endpointError) throw new Error(endpointError);
    const missing = [];
    if (!bucket) missing.push('S3_BUCKET (set to uploads for Neon)');
    if (!endpoint) missing.push('AWS_ENDPOINT_URL_S3 or S3_ENDPOINT');
    if (!accessKeyId) missing.push('AWS_ACCESS_KEY_ID or S3_ACCESS_KEY_ID');
    if (!secretAccessKey) missing.push('AWS_SECRET_ACCESS_KEY or S3_SECRET_ACCESS_KEY');
    if (missing.length) {
      throw new Error(`Cloud storage not configured yet. Missing Render env vars: ${missing.join(', ')}`);
    }
  };

  const getStatus = () => {
    if (provider === 'cloudinary') {
      const missing = [];
      if (!cleanEnv(process.env.CLOUDINARY_CLOUD_NAME)) missing.push('CLOUDINARY_CLOUD_NAME');
      if (!cleanEnv(process.env.CLOUDINARY_API_KEY)) missing.push('CLOUDINARY_API_KEY');
      if (!cleanEnv(process.env.CLOUDINARY_API_SECRET)) missing.push('CLOUDINARY_API_SECRET');
      return {
        provider: 'cloudinary',
        persistent_cloud: true,
        configured: missing.length === 0,
        missing_vars: missing,
        error: null,
      };
    }
    if (provider === 's3') {
      const missing = [];
      if (!bucket) missing.push('S3_BUCKET');
      if (!endpoint) missing.push('S3_ENDPOINT / AWS_ENDPOINT_URL_S3');
      if (!accessKeyId) missing.push('S3_ACCESS_KEY_ID / AWS_ACCESS_KEY_ID');
      if (!secretAccessKey) missing.push('S3_SECRET_ACCESS_KEY / AWS_SECRET_ACCESS_KEY');
      return {
        provider: isNeonStorage ? 'neon-s3' : 's3',
        persistent_cloud: true,
        configured: !endpointError && missing.length === 0,
        bucket: bucket || null,
        missing_vars: missing,
        error: endpointError,
      };
    }
    return {
      provider: 'local',
      persistent_cloud: false,
      configured: true,
      missing_vars: [],
      error: null,
    };
  };

  return {
    provider,
    getStatus,

    async uploadFile({ buffer, originalFilename, mimeType, prefix = 'bills' }) {
      const ext =
        path.extname(originalFilename || '').toLowerCase() ||
        (mimeType === 'application/pdf' ? '.pdf' : '.jpg');
      const key = `${prefix}/${new Date().toISOString().slice(0, 7)}/${prefix === 'projects' ? 'house' : 'bill'}_${Date.now()}_${crypto
        .randomBytes(5)
        .toString('hex')}${ext}`;

      if (provider === 's3') {
        assertS3Configured();
        await s3Client.send(
          new PutObjectCommand({
            Bucket: bucket,
            Key: key,
            Body: buffer,
            ContentType: mimeType,
          })
        );
        const publicBase = process.env.S3_PUBLIC_BASE_URL
          ? process.env.S3_PUBLIC_BASE_URL.replace(/\/$/, '')
          : null;
        const fileUrl = publicBase ? `${publicBase}/${key}` : `s3://${bucket}/${key}`;
        return { storage_provider: 's3', storage_key: key, file_url: fileUrl };
      }

      if (provider === 'cloudinary') {
        const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
        const apiKey = process.env.CLOUDINARY_API_KEY;
        const apiSecret = process.env.CLOUDINARY_API_SECRET;
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = process.env.CLOUDINARY_FOLDER || 'dream-home-bills';
        const sigStr = `folder=${folder}&timestamp=${timestamp}${apiSecret}`;
        const signature = crypto.createHash('sha1').update(sigStr).digest('hex');

        const resourceType = mimeType === 'application/pdf' ? 'raw' : 'image';
        const form = new FormData();
        form.append('file', new Blob([buffer], { type: mimeType }), originalFilename);
        form.append('api_key', apiKey);
        form.append('timestamp', String(timestamp));
        form.append('folder', folder);
        form.append('signature', signature);

        const resp = await fetch(
          `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
          { method: 'POST', body: form }
        );
        const data = await resp.json();
        if (!resp.ok) {
          throw new Error(data?.error?.message || 'Cloudinary upload failed');
        }
        return {
          storage_provider: 'cloudinary',
          storage_key: data.public_id,
          file_url: data.secure_url,
        };
      }

      // Local fallback (development & test environments)
      fs.mkdirSync(billsDir, { recursive: true });
      const flatName = path.basename(key);
      fs.writeFileSync(path.join(billsDir, flatName), buffer);
      return {
        storage_provider: 'local',
        storage_key: flatName,
        file_url: `/local-storage/bills/${flatName}`,
      };
    },

    async getFileStreamOrBuffer(bill) {
      if (bill.storage_provider === 's3') {
        assertS3Configured();
        const resp = await s3Client.send(
          new GetObjectCommand({
            Bucket: bucket,
            Key: bill.storage_key,
          })
        );
        const chunks = [];
        for await (const chunk of resp.Body) chunks.push(chunk);
        return Buffer.concat(chunks);
      }

      if (bill.storage_provider === 'cloudinary') {
        const resp = await fetch(bill.file_url);
        if (!resp.ok) throw new Error('Unable to fetch file from Cloudinary');
        return Buffer.from(await resp.arrayBuffer());
      }

      const filePath = path.join(billsDir, bill.storage_key);
      if (!fs.existsSync(filePath)) return null;
      return fs.readFileSync(filePath);
    },

    async deleteStoredFile(bill) {
      try {
        if (bill.storage_provider === 's3' && s3Client) {
          await s3Client.send(
            new DeleteObjectCommand({ Bucket: bucket, Key: bill.storage_key })
          );
        } else if (bill.storage_provider === 'local') {
          const p = path.join(billsDir, bill.storage_key);
          if (fs.existsSync(p)) fs.unlinkSync(p);
        }
      } catch (_err) {
        // Keep metadata soft-delete resilient even if remote cleanup warns
      }
    },
  };
}
