import express from 'express';
import cors from 'cors';
import sgMail from '@sendgrid/mail';
import { google } from 'googleapis';
import dotenv from 'dotenv';
import { validateRoiInput, calculateRoi } from './lib/roi.js';
import { generateROIPDF } from './lib/pdf.js';

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

if (process.env.SENDGRID_API_KEY) sgMail.setApiKey(process.env.SENDGRID_API_KEY);

// Gmail API OAuth2 client
const oauth2Client = new google.auth.OAuth2(
  process.env.GMAIL_CLIENT_ID,
  process.env.GMAIL_CLIENT_SECRET,
  'https://developers.google.com/oauthplayground'
);
if (process.env.GMAIL_REFRESH_TOKEN) {
  oauth2Client.setCredentials({ refresh_token: process.env.GMAIL_REFRESH_TOKEN });
}

// Initialize Google Sheets API
const sheets = google.sheets('v4');
const serviceAccountJSON = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
const authConfig = serviceAccountJSON && serviceAccountJSON.trim().startsWith('{')
  ? { credentials: JSON.parse(serviceAccountJSON), scopes: ['https://www.googleapis.com/auth/spreadsheets'] }
  : { keyFile: serviceAccountJSON, scopes: ['https://www.googleapis.com/auth/spreadsheets'] };
const auth = new google.auth.GoogleAuth(authConfig);

const SPREADSHEET_ID = process.env.GOOGLE_SHEET_ID;
const RANGE = 'Sheet1!A:H';

// Save calculation to Google Sheets
async function saveToGoogleSheets(data) {
  try {
    const authClient = await auth.getClient();
    
    const values = [
      [
        new Date().toISOString(),
        data.email,
        data.taskName,
        data.industry,
        data.employees,
        data.hoursPerWeek,
        data.hourlyRate,
        data.yearlyLoss,
      ],
    ];

    await sheets.spreadsheets.values.append({
      auth: authClient,
      spreadsheetId: SPREADSHEET_ID,
      range: RANGE,
      valueInputOption: 'RAW',
      requestBody: { values },
    });

    console.log('Data saved to Google Sheets');
  } catch (error) {
    console.error('Error saving to Google Sheets:', error);
    throw error;
  }
}

// Send email with PDF attachment
async function sendEmailWithPDF(email, data, pdfBuffer) {
  const htmlBody = `
    <h2>Hey there! 👋</h2>
    <p>Thanks for calculating your ROI with Bayou Bros.</p>
    <p><strong>Here's what you're losing:</strong></p>
    <ul>
      <li>Weekly Loss: <strong>$${data.weeklyLoss.toFixed(2)}</strong></li>
      <li>Monthly Loss: <strong>$${data.monthlyLoss.toFixed(2)}</strong></li>
      <li>Yearly Loss: <strong>$${data.yearlyLoss.toFixed(2)}</strong></li>
    </ul>
    <p>Your complete report is attached. Ready to learn how AI can eliminate these costs?</p>
    <p><a href="https://bayoubiz.systeme.io/c8ac11b7" style="background-color:#40E0D0;color:#1a2332;padding:12px 24px;text-decoration:none;border-radius:6px;display:inline-block;font-weight:bold;">Schedule Your Strategy Call</a></p>
    <p>Best,<br/>Bayou Bros Team</p>
  `;

  // Use Gmail API if OAuth2 credentials are configured
  if (process.env.GMAIL_REFRESH_TOKEN) {
    const gmail = google.gmail({ version: 'v1', auth: oauth2Client });
    const boundary = 'boundary_bayoubros';
    const wrap76 = (b64) => b64.match(/.{1,76}/g).join('\r\n');
    const htmlBase64 = wrap76(Buffer.from(htmlBody, 'utf8').toString('base64'));
    const pdfBase64 = wrap76(pdfBuffer.toString('base64'));

    const rawMessage = [
      `To: ${email}`,
      `From: Bayou Bros <bayou.biz.25@gmail.com>`,
      `Subject: Your AI Automation ROI Report`,
      `MIME-Version: 1.0`,
      `Content-Type: multipart/mixed; boundary="${boundary}"`,
      ``,
      `--${boundary}`,
      `Content-Type: text/html; charset="UTF-8"`,
      `Content-Transfer-Encoding: base64`,
      ``,
      htmlBase64,
      `--${boundary}`,
      `Content-Type: application/pdf; name="ROI_Report.pdf"`,
      `Content-Transfer-Encoding: base64`,
      `Content-Disposition: attachment; filename="ROI_Report.pdf"`,
      ``,
      pdfBase64,
      `--${boundary}--`,
    ].join('\r\n');

    const encoded = Buffer.from(rawMessage).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    await gmail.users.messages.send({ userId: 'me', requestBody: { raw: encoded } });
    console.log('Email sent via Gmail API to:', email);
    return;
  }

  // Fallback to SendGrid
  if (!process.env.SENDGRID_API_KEY) throw new Error('No email service configured');
  await sgMail.send({
    from: { name: 'Bayou Bros', email: 'bayou.biz.25@gmail.com' },
    to: email,
    subject: 'Your AI Automation ROI Report',
    html: htmlBody,
    attachments: [{ filename: 'ROI_Report.pdf', content: pdfBuffer.toString('base64'), type: 'application/pdf', disposition: 'attachment' }],
  });
  console.log('Email sent via SendGrid to:', email);
}

// API endpoint to calculate and save ROI
app.post('/api/calculate-roi', async (req, res) => {
  try {
    const parsed = validateRoiInput(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const results = calculateRoi(parsed.values);
    const data = { ...parsed.values, ...results };

    // Save to Google Sheets (optional - won't fail if not configured)
    try {
      await saveToGoogleSheets(data);
    } catch (error) {
      console.warn('Warning: Could not save to Google Sheets:', error.message);
    }

    // Generate PDF
    const pdfBuffer = await generateROIPDF(data);

    // Send email with PDF (optional - won't fail if email service is down)
    let emailSent = false;
    try {
      await sendEmailWithPDF(data.email, data, pdfBuffer);
      emailSent = true;
    } catch (error) {
      console.warn('Warning: Could not send email:', error.message);
    }

    res.json({ success: true, emailSent, data: results });
  } catch (error) {
    console.error('Error in /api/calculate-roi:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

// API endpoint to get PDF for download.
// Figures are recomputed from the inputs, never taken from the client.
app.post('/api/generate-pdf', async (req, res) => {
  try {
    const parsed = validateRoiInput(req.body);
    if (!parsed.ok) return res.status(400).json({ error: parsed.error });

    const pdfBuffer = await generateROIPDF({ ...parsed.values, ...calculateRoi(parsed.values) });

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename="ROI_Report.pdf"');
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Error generating PDF:', error);
    res.status(500).json({ error: 'Internal server error' });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
