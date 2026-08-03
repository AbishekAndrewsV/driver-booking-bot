import nodemailer from 'nodemailer';
import config from '../config/env.js';

let _transporter = null;

const getTransporter = () => {
  if (_transporter) return _transporter;
  _transporter = nodemailer.createTransport({
    host:   config.smtp.host,
    port:   config.smtp.port,
    secure: false, // STARTTLS on port 587
    auth: {
      user: config.smtp.user,
      pass: config.smtp.pass,
    },
    tls: { ciphers: 'SSLv3' }, // required for Office365
  });
  return _transporter;
};

export const sendOTPEmail = async (toEmail, otp) => {
  if (!config.smtp.configured) {
    console.error('[emailService] SMTP not configured — cannot send OTP');
    return false;
  }
  try {
    const transporter = getTransporter();
    await transporter.sendMail({
      from:    `"Driver Booking Bot" <${config.smtp.from}>`,
      to:      toEmail,
      subject: 'Your Driver Booking Bot Login Code',
      text:    `Your one-time login code is: ${otp}\n\nThis code expires in 5 minutes.\n\nDo not share this code with anyone.`,
      html: `
        <div style="font-family:sans-serif;max-width:420px;padding:24px;border:1px solid #e0e0e0;border-radius:8px">
          <h2 style="margin-top:0;color:#1a73e8">Driver Booking Bot</h2>
          <p>Your one-time login code is:</p>
          <div style="font-size:40px;font-weight:700;letter-spacing:10px;color:#1a73e8;padding:16px 0">${otp}</div>
          <p>This code expires in <strong>5 minutes</strong>.</p>
          <p>Once you have the code, reply in the chat:<br>
             <code style="background:#f5f5f5;padding:4px 8px">/login ${toEmail} ${otp}</code></p>
          <p style="color:#999;font-size:12px;margin-bottom:0">Do not share this code with anyone.</p>
        </div>
      `,
    });
    return true;
  } catch (err) {
    console.error('[emailService] sendOTPEmail failed:', err.message);
    return false;
  }
};
