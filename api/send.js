const nodemailer = require('nodemailer');

const recent = new Map(); // простая защита от повторных отправок

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(405).json({ success: false });

  const p = req.body || {};
  if (p.botcheck) return res.status(200).json({ success: true });

  const clean = (v, n = 3000) => String(v || '-').slice(0, n);
  const line = (v, n) => clean(v, n).replace(/[\r\n]+/g, ' ');
  const email = String(p.email || '').trim();
  if (!p.name || !p.company || email.length > 200 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email)) {
    return res.status(400).json({ success: false });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0];
  if (Date.now() - (recent.get(ip) || 0) < 60000) return res.status(429).json({ success: false });

  const { SMTP_USER, SMTP_PASS, OWNER_EMAIL } = process.env;
  const transport = nodemailer.createTransport({
    host: 'mail.privateemail.com',
    port: 465,
    secure: true,
    auth: { user: SMTP_USER, pass: SMTP_PASS }
  });
  const from = { name: 'STAKELINE', address: SMTP_USER };

  try {
    // Письмо вам
    await transport.sendMail({
      from,
      to: OWNER_EMAIL || SMTP_USER,
      replyTo: email,
      subject: 'New consultation request: ' + line(p.company, 100),
      text: ['Name: ' + line(p.name, 200), 'Company: ' + line(p.company, 200), 'Email: ' + email,
             'Jurisdiction: ' + line(p.jurisdiction, 200), 'Interests: ' + line(p.interests, 300),
             '', clean(p.message)].join('\n')
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ success: false });
  }
  recent.set(ip, Date.now());

  // Автоответ клиенту
  let confirmed = true;
  try {
    await transport.sendMail({
      from,
      to: email,
      subject: 'Thank You for Your Inquiry!',
      text: 'Hello,\n\n' +
            'Thank you for reaching out to STAKELINE! We appreciate your inquiry and are committed to providing you with the best possible service.\n\n' +
            'Please allow us time to review your request, and we will get back to you shortly.\n\n' +
            'To ensure your privacy and security, please do not send any identity documents or sensitive financial information via email.\n\n' +
            'We look forward to connecting with you soon!\n\n' +
            'Best regards,\nThe STAKELINE Team'
    });
  } catch (err) {
    console.error(err);
    confirmed = false;
  }
  return res.status(200).json({ success: true, confirmed });
};
