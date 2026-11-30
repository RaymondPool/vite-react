import nodemailer from 'nodemailer';
import { google } from 'googleapis';
import { validateRoiInput, calculateRoi } from '../lib/roi.js';
import { generateROIPDF } from '../lib/pdf.js';

async function sendEmailWithPDF(email, data, pdfBuffer) {
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD,
    },
  });

  await transporter.sendMail({
    from: process.env.GMAIL_USER,
    to: email,
    subject: 'Your AI Automation ROI Report',
    html: `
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
    `,
    attachments: [
      { filename: 'ROI_Report.pdf', content: pdfBuffer, contentType: 'application/pdf' },
    ],
  });
}

async function saveToGoogleSheets(data) {
  const sheets = google.sheets('v4');
  let auth;

  if (process.env.GOOGLE_SERVICE_ACCOUNT_JSON) {
    const credentials = JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_JSON);
    auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  } else {
    auth = new google.auth.GoogleAuth({
      keyFile: process.env.GOOGLE_SERVICE_ACCOUNT_KEY,
      scopes: ['https://www.googleapis.com/auth/spreadsheets'],
    });
  }

  const authClient = await auth.getClient();
  await sheets.spreadsheets.values.append({
    auth: authClient,
    spreadsheetId: process.env.GOOGLE_SHEET_ID,
    range: 'Sheet1!A:H',
    valueInputOption: 'RAW',
    requestBody: {
      values: [[
        new Date().toISOString(),
        data.email,
        data.taskName,
        data.industry,
        data.employees,
        data.hoursPerWeek,
        data.hourlyRate,
        data.yearlyLoss,
      ]],
    },
  });
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const parsed = validateRoiInput(req.body);
  if (!parsed.ok) return res.status(400).json({ error: parsed.error });

  const results = calculateRoi(parsed.values);
  const data = { ...parsed.values, ...results };

  try {
    await saveToGoogleSheets(data);
  } catch (err) {
    console.warn('Google Sheets skipped:', err.message);
  }

  let pdfBuffer;
  try {
    pdfBuffer = await generateROIPDF(data);
  } catch (err) {
    console.error('PDF generation failed:', err.message);
    return res.status(500).json({ error: 'PDF generation failed' });
  }

  let emailSent = false;
  try {
    await sendEmailWithPDF(data.email, data, pdfBuffer);
    emailSent = true;
  } catch (err) {
    console.warn('Email skipped:', err.message);
  }

  return res.json({ success: true, emailSent, data: results });
}
