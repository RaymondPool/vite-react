// Shared ROI math + input validation. Used by server.js and the api/ handlers
// so the numbers can never drift between them.

export const WEEKS_PER_YEAR = 52;
export const MONTHS_PER_YEAR = 12;

const LIMITS = {
  employees: { min: 1, max: 100000 },
  hoursPerWeek: { min: 0.1, max: 168 },
  hourlyRate: { min: 0.01, max: 10000 },
};

const EMAIL_RE = /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/;

const round2 = (n) => Math.round(n * 100) / 100;

function toNumber(value) {
  if (typeof value === 'number') return value;
  if (typeof value === 'string' && value.trim() !== '') return Number(value);
  return NaN;
}

function toText(value, maxLen) {
  if (typeof value !== 'string') return '';
  // Strip control characters (incl. CR/LF) so values are safe in headers, PDFs and sheets.
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, maxLen);
}

/**
 * Validate and normalise raw request input.
 * Returns { ok: true, values } or { ok: false, error }.
 */
export function validateRoiInput(input = {}) {
  const email = toText(input.email, 254);
  if (!EMAIL_RE.test(email)) return { ok: false, error: 'Please enter a valid email address.' };

  const taskName = toText(input.taskName, 200);
  if (!taskName) return { ok: false, error: 'Please describe the manual task.' };

  const industry = toText(input.industry, 100);
  if (!industry) return { ok: false, error: 'Please select an industry.' };

  const employees = toNumber(input.employees);
  if (!Number.isFinite(employees) || !Number.isInteger(employees) ||
      employees < LIMITS.employees.min || employees > LIMITS.employees.max) {
    return { ok: false, error: 'Employees must be a whole number of 1 or more.' };
  }

  const hoursPerWeek = toNumber(input.hoursPerWeek);
  if (!Number.isFinite(hoursPerWeek) ||
      hoursPerWeek < LIMITS.hoursPerWeek.min || hoursPerWeek > LIMITS.hoursPerWeek.max) {
    return { ok: false, error: 'Hours per week must be between 0.1 and 168.' };
  }

  const hourlyRate = toNumber(input.hourlyRate);
  if (!Number.isFinite(hourlyRate) ||
      hourlyRate < LIMITS.hourlyRate.min || hourlyRate > LIMITS.hourlyRate.max) {
    return { ok: false, error: 'Hourly rate must be greater than 0.' };
  }

  return { ok: true, values: { email, taskName, industry, employees, hoursPerWeek, hourlyRate } };
}

/**
 * Yearly is the base figure (52 weeks) so it agrees with hoursPerYear;
 * monthly is yearly / 12. Previously yearly was weekly * 4.33 * 12 (51.96 weeks).
 */
export function calculateRoi({ employees, hoursPerWeek, hourlyRate }) {
  const hoursPerWeekTotal = employees * hoursPerWeek;
  const weeklyLoss = hoursPerWeekTotal * hourlyRate;
  const yearlyLoss = weeklyLoss * WEEKS_PER_YEAR;
  const monthlyLoss = yearlyLoss / MONTHS_PER_YEAR;

  return {
    weeklyLoss: round2(weeklyLoss),
    monthlyLoss: round2(monthlyLoss),
    yearlyLoss: round2(yearlyLoss),
    hoursPerYear: Math.round(hoursPerWeekTotal * WEEKS_PER_YEAR * 10) / 10,
  };
}
