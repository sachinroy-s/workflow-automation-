const Credential = require('../models/Credential');
const AppError = require('../utils/AppError');
const { assertOwnership } = require('../middleware/auth');
const { encryptSecret, decryptSecret } = require('../utils/crypto');

exports.listCredentials = async (req, res, next) => {
  try {
    const filter = req.user.role === 'admin' ? {} : { ownerId: req.user.id };
    const items = await Credential.find(filter)
      .select('-encryptedData -iv -authTag')
      .sort({ updatedAt: -1 })
      .lean();

    res.status(200).json({ items });
  } catch (err) {
    next(err);
  }
};

exports.createCredential = async (req, res, next) => {
  try {
    const { name, type, data } = req.body;
    const encrypted = encryptSecret(data);

    const cred = await Credential.create({
      ownerId: req.user.id,
      name,
      type,
      ...encrypted,
    });

    res.status(201).json({ credential: cred.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.updateCredential = async (req, res, next) => {
  try {
    const cred = await Credential.findById(req.params.id);
    if (!cred) {
      throw new AppError(404, 'CREDENTIAL_NOT_FOUND', 'Credential not found');
    }
    assertOwnership(cred.ownerId, req.user);

    const { name, type, data } = req.body;
    if (name !== undefined) cred.name = name;
    if (type !== undefined) cred.type = type;
    if (data !== undefined) {
      const encrypted = encryptSecret(data);
      cred.encryptedData = encrypted.encryptedData;
      cred.iv = encrypted.iv;
      cred.authTag = encrypted.authTag;
    }

    await cred.save();
    res.status(200).json({ credential: cred.toSafeJSON() });
  } catch (err) {
    next(err);
  }
};

exports.deleteCredential = async (req, res, next) => {
  try {
    const cred = await Credential.findById(req.params.id);
    if (!cred) {
      throw new AppError(404, 'CREDENTIAL_NOT_FOUND', 'Credential not found');
    }
    assertOwnership(cred.ownerId, req.user);

    await cred.deleteOne();
    res.status(200).json({ message: 'Credential deleted' });
  } catch (err) {
    next(err);
  }
};

exports.testCredential = async (req, res, next) => {
  try {
    const cred = await Credential.findById(req.params.id);
    if (!cred) {
      throw new AppError(404, 'CREDENTIAL_NOT_FOUND', 'Credential not found');
    }
    assertOwnership(cred.ownerId, req.user);

    const secret = decryptSecret({
      encryptedData: cred.encryptedData,
      iv: cred.iv,
      authTag: cred.authTag,
    });

    // Validate structure without leaking secret values
    if (cred.type === 'smtp') {
      if (!secret.host || !secret.user) {
        return res.status(200).json({ ok: false, message: 'Missing SMTP host or user' });
      }
      return res.status(200).json({ ok: true, message: 'SMTP credential structure valid' });
    }

    if (cred.type === 'telegram') {
      if (!secret.botToken) {
        return res.status(200).json({ ok: false, message: 'Missing Telegram botToken' });
      }
      return res.status(200).json({ ok: true, message: 'Telegram credential structure valid' });
    }

    if (cred.type === 'discord') {
      if (!secret.webhookUrl || !String(secret.webhookUrl).startsWith('https://')) {
        return res.status(200).json({ ok: false, message: 'Missing valid Discord webhookUrl' });
      }
      return res.status(200).json({ ok: true, message: 'Discord webhook credential valid' });
    }

    const hasKey = Boolean(secret.apiKey || secret.token || Object.keys(secret).length > 0);
    return res.status(200).json({
      ok: hasKey,
      message: hasKey ? 'Credential decrypted and verified' : 'Credential payload is empty',
    });
  } catch (err) {
    next(err);
  }
};
