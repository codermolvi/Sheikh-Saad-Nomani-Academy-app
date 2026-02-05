/**
 * AWS S3 Service for file uploads and downloads
 * Uses browser-native crypto API for AWS Signature Version 4 signing
 */

const env = import.meta.env || {};
const S3_REGION = env.VITE_AWS_REGION || env.AWS_REGION || 'eu-north-1';
const S3_BUCKET = env.VITE_AWS_S3_BUCKET || env.AWS_S3_BUCKET || 'temp-bucket-trtl';
const ACCESS_KEY_ID = env.VITE_AWS_ACCESS_KEY_ID || env.AWS_ACCESS_KEY_ID;
const SECRET_ACCESS_KEY = env.VITE_AWS_SECRET_ACCESS_KEY || env.AWS_SECRET_ACCESS_KEY;

const encoder = new TextEncoder();

function bufferToHex(buffer) {
  const bytes = new Uint8Array(buffer);
  let result = '';
  for (let i = 0; i < bytes.length; i += 1) {
    result += bytes[i].toString(16).padStart(2, '0');
  }
  return result;
}

async function sha256Hex(message) {
  const data = typeof message === 'string' ? encoder.encode(message) : message;
  const digest = await crypto.subtle.digest('SHA-256', data);
  return bufferToHex(digest);
}

async function hmacRaw(key, data) {
  const keyBuffer = typeof key === 'string' ? encoder.encode(key) : key;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const dataBuffer = typeof data === 'string' ? encoder.encode(data) : data;
  return crypto.subtle.sign('HMAC', cryptoKey, dataBuffer);
}

async function hmacHex(key, data) {
  const signature = await hmacRaw(key, data);
  return bufferToHex(signature);
}

async function getSignatureKey(secretKey, dateStamp, region, service) {
  const kDate = await hmacRaw(`AWS4${secretKey}`, dateStamp);
  const kRegion = await hmacRaw(kDate, region);
  const kService = await hmacRaw(kRegion, service);
  return hmacRaw(kService, 'aws4_request');
}

function canonicalUri(key) {
  return '/' + key.split('/').map(encodeURIComponent).join('/');
}

class S3Service {
  constructor() {
    this.region = S3_REGION;
    this.bucket = S3_BUCKET;
    this.accessKeyId = ACCESS_KEY_ID;
    this.secretAccessKey = SECRET_ACCESS_KEY;
  }

  /**
   * Check if AWS credentials are configured
   */
  isConfigured() {
    return !!(this.accessKeyId && this.secretAccessKey);
  }

  /**
   * Generate presigned URL for GET (download) operations
   */
  async getPresignedDownloadUrl(key, expires = 300) {
    if (!this.isConfigured()) {
      throw new Error('AWS credentials not configured');
    }

    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const amzDate = `${dateStamp}T${now.toISOString().slice(11, 19).replace(/:/g, '')}Z`;
    const service = 's3';
    const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const algorithm = 'AWS4-HMAC-SHA256';
    const host = `${this.bucket}.s3.${this.region}.amazonaws.com`;
    const signedHeaders = 'host';

    const params = new URLSearchParams({
      'X-Amz-Algorithm': algorithm,
      'X-Amz-Credential': `${this.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expires),
      'X-Amz-SignedHeaders': signedHeaders
    });

    const canonicalQuery = params.toString();
    const canonicalRequest = [
      'GET',
      canonicalUri(key),
      canonicalQuery,
      `host:${host}`,
      '',
      signedHeaders,
      'UNSIGNED-PAYLOAD'
    ].join('\n');

    const stringToSign = [
      algorithm,
      amzDate,
      credentialScope,
      await sha256Hex(canonicalRequest)
    ].join('\n');

    const signingKey = await getSignatureKey(this.secretAccessKey, dateStamp, this.region, service);
    const signature = await hmacHex(signingKey, stringToSign);

    return `https://${host}${canonicalUri(key)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  /**
   * Generate presigned URL for PUT (upload) operations
   */
  async getPresignedUploadUrl(key, contentType, expires = 300) {
    if (!this.isConfigured()) {
      throw new Error('AWS credentials not configured');
    }

    const now = new Date();
    const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
    const amzDate = `${dateStamp}T${now.toISOString().slice(11, 19).replace(/:/g, '')}Z`;
    const service = 's3';
    const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
    const algorithm = 'AWS4-HMAC-SHA256';
    const host = `${this.bucket}.s3.${this.region}.amazonaws.com`;
    const signedHeaders = 'content-type;host';

    const params = new URLSearchParams({
      'X-Amz-Algorithm': algorithm,
      'X-Amz-Credential': `${this.accessKeyId}/${credentialScope}`,
      'X-Amz-Date': amzDate,
      'X-Amz-Expires': String(expires),
      'X-Amz-SignedHeaders': signedHeaders
    });

    const canonicalQuery = params.toString();
    const canonicalRequest = [
      'PUT',
      canonicalUri(key),
      canonicalQuery,
      `content-type:${contentType}`,
      `host:${host}`,
      '',
      signedHeaders,
      'UNSIGNED-PAYLOAD'
    ].join('\n');

    const stringToSign = [
      algorithm,
      amzDate,
      credentialScope,
      await sha256Hex(canonicalRequest)
    ].join('\n');

    const signingKey = await getSignatureKey(this.secretAccessKey, dateStamp, this.region, service);
    const signature = await hmacHex(signingKey, stringToSign);

    return `https://${host}${canonicalUri(key)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  /**
   * Upload a file to S3
   * @param {File} file - The file to upload
   * @param {string} key - The S3 key (path) for the file
   * @returns {Promise<{success: boolean, url?: string, error?: string}>}
   */
  async uploadFile(file, key) {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          error: 'AWS credentials not configured. Please check your environment variables.'
        };
      }

      // Get presigned upload URL
      const uploadUrl = await this.getPresignedUploadUrl(key, file.type);

      // Upload the file using fetch
      const response = await fetch(uploadUrl, {
        method: 'PUT',
        body: file,
        headers: {
          'Content-Type': file.type
        }
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('S3 upload failed:', response.status, errorText);
        return {
          success: false,
          error: `Upload failed: ${response.status} ${response.statusText}`
        };
      }

      // Return the S3 key (use getPresignedDownloadUrl to get viewable URL)
      return {
        success: true,
        key: key
      };
    } catch (error) {
      console.error('S3 upload error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Delete a file from S3
   * @param {string} key - The S3 key (path) of the file to delete
   * @returns {Promise<{success: boolean, error?: string}>}
   */
  async deleteFile(key) {
    try {
      if (!this.isConfigured()) {
        return {
          success: false,
          error: 'AWS credentials not configured'
        };
      }

      const now = new Date();
      const dateStamp = now.toISOString().slice(0, 10).replace(/-/g, '');
      const amzDate = `${dateStamp}T${now.toISOString().slice(11, 19).replace(/:/g, '')}Z`;
      const service = 's3';
      const credentialScope = `${dateStamp}/${this.region}/${service}/aws4_request`;
      const algorithm = 'AWS4-HMAC-SHA256';
      const host = `${this.bucket}.s3.${this.region}.amazonaws.com`;
      const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
      const payloadHash = await sha256Hex('');

      const canonicalRequest = [
        'DELETE',
        canonicalUri(key),
        '',
        `host:${host}`,
        `x-amz-content-sha256:${payloadHash}`,
        `x-amz-date:${amzDate}`,
        '',
        signedHeaders,
        payloadHash
      ].join('\n');

      const stringToSign = [
        algorithm,
        amzDate,
        credentialScope,
        await sha256Hex(canonicalRequest)
      ].join('\n');

      const signingKey = await getSignatureKey(this.secretAccessKey, dateStamp, this.region, service);
      const signature = await hmacHex(signingKey, stringToSign);

      const authorization = `${algorithm} Credential=${this.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

      const response = await fetch(`https://${host}${canonicalUri(key)}`, {
        method: 'DELETE',
        headers: {
          'Host': host,
          'x-amz-date': amzDate,
          'x-amz-content-sha256': payloadHash,
          'Authorization': authorization
        }
      });

      if (!response.ok && response.status !== 204) {
        return {
          success: false,
          error: `Delete failed: ${response.status}`
        };
      }

      return { success: true };
    } catch (error) {
      console.error('S3 delete error:', error);
      return {
        success: false,
        error: error.message
      };
    }
  }

  /**
   * Upload employee profile photo
   * @param {string} employeeId - The employee ID
   * @param {File} photoFile - The photo file to upload
   * @returns {Promise<{success: boolean, s3Key?: string, error?: string}>}
   */
  async uploadEmployeePhoto(employeeId, photoFile) {
    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (!allowedTypes.includes(photoFile.type)) {
      return {
        success: false,
        error: 'Invalid file type. Please upload a JPEG, PNG, GIF, or WebP image.'
      };
    }

    // Validate file size (max 5MB)
    const maxSize = 5 * 1024 * 1024;
    if (photoFile.size > maxSize) {
      return {
        success: false,
        error: 'File size too large. Maximum size is 5MB.'
      };
    }

    // Generate S3 key
    const fileExtension = photoFile.name.split('.').pop().toLowerCase();
    const key = `employees/${employeeId}/profile_${Date.now()}.${fileExtension}`;

    // Upload to S3
    const result = await this.uploadFile(photoFile, key);

    if (result.success) {
      return {
        success: true,
        s3Key: key
      };
    }

    return result;
  }

  /**
   * Get presigned URL for an employee photo
   * @param {string} s3Key - The S3 key of the photo
   * @param {number} expires - URL expiration time in seconds (default 1 hour)
   * @returns {Promise<string>}
   */
  async getEmployeePhotoUrl(s3Key, expires = 3600) {
    if (!s3Key) return null;
    return this.getPresignedDownloadUrl(s3Key, expires);
  }

  /**
   * Get the S3 key from a full URL
   */
  getKeyFromUrl(url) {
    if (!url) return null;
    try {
      const urlObj = new URL(url);
      // Remove leading slash
      return urlObj.pathname.substring(1);
    } catch {
      return null;
    }
  }
}

export default new S3Service();
