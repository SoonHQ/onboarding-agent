import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const outputBaseDir = path.join(__dirname, '../../output');

// Ensure output directory exists
async function ensureOutputDir() {
  try {
    await fs.mkdir(outputBaseDir, { recursive: true });
  } catch (error) {
    // Directory might already exist
  }
}

/**
 * Get or create a timestamped output directory for this extraction session
 * @param {string} sessionId - Optional session ID, if not provided creates new timestamp folder
 * @returns {Promise<string>} Path to the session output directory
 */
export async function getSessionOutputDir(sessionId = null) {
  await ensureOutputDir();
  
  if (sessionId) {
    // Use session ID if provided (for consistency)
    const sessionDir = path.join(outputBaseDir, sessionId);
    await fs.mkdir(sessionDir, { recursive: true });
    return sessionDir;
  } else {
    // Create timestamped folder with milliseconds for uniqueness
    // Format: 2025-11-10T12-30-45-123 (YYYY-MM-DDTHH-MM-SS-mmm)
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');
    const milliseconds = String(now.getMilliseconds()).padStart(3, '0');
    const timestamp = `${year}-${month}-${day}T${hours}-${minutes}-${seconds}-${milliseconds}`;
    const sessionDir = path.join(outputBaseDir, timestamp);
    await fs.mkdir(sessionDir, { recursive: true });
    return sessionDir;
  }
}

/**
 * Get the base output directory (for simple direct generation)
 * @returns {Promise<string>} Path to the base output directory
 */
export async function getBaseOutputDir() {
  await ensureOutputDir();
  return outputBaseDir;
}

/**
 * Generate shift pattern week template JSON
 * @param {Object} extractedData - Data extracted from schedule
 * @param {string} outputDir - Directory to write the file to
 * @returns {Promise<string>} Path to generated JSON file
 */
export async function generateShiftPatternTemplate(extractedData, outputDir) {
  // Extract weeks array from the agent's response
  // The agent returns { weeks: [...], employees: [...], schedule: [...] }
  const weeks = extractedData.weeks || [];
  
  // If weeks is an array of week objects, use it directly
  // Otherwise, wrap it in the expected format
  const template = Array.isArray(weeks) ? weeks : [weeks];

  const filePath = path.join(outputDir, 'shift-pattern-template.json');
  await fs.writeFile(filePath, JSON.stringify(template, null, 2));
  
  return filePath;
}

/**
 * Generate employee information JSON
 * @param {Object} extractedData - Data extracted from schedule
 * @param {string} outputDir - Directory to write the file to
 * @returns {Promise<string>} Path to generated JSON file
 */
export async function generateEmployeeInfo(extractedData, outputDir) {
  const employees = extractedData.employees || [];

  const filePath = path.join(outputDir, 'employees.json');
  await fs.writeFile(filePath, JSON.stringify(employees, null, 2));
  
  return filePath;
}

/**
 * Generate schedule conversion to Soon format JSON
 * @param {Object} extractedData - Data extracted from schedule
 * @param {string} outputDir - Directory to write the file to
 * @returns {Promise<string>} Path to generated JSON file
 */
export async function generateSoonSchedule(extractedData, outputDir) {
  const schedule = extractedData.schedule || [];

  const filePath = path.join(outputDir, 'soon-schedule.json');
  await fs.writeFile(filePath, JSON.stringify(schedule, null, 2));
  
  return filePath;
}

/**
 * Generate all three JSON outputs
 * @param {Object} extractedData - Data extracted from schedule
 * @param {string} sessionId - Optional session ID for organizing outputs (if null, creates timestamped folder)
 * @returns {Promise<Object>} Paths to all generated JSON files and output directory
 */
export async function generateAllOutputs(extractedData, sessionId = null) {
  // Always create a timestamped folder for each extraction run
  // This ensures each run creates a new folder and doesn't overwrite previous outputs
  const outputDir = await getSessionOutputDir(sessionId);
  
  console.log('Generated output directory:', outputDir);
  
  const [shiftPattern, employees, soonSchedule] = await Promise.all([
    generateShiftPatternTemplate(extractedData, outputDir),
    generateEmployeeInfo(extractedData, outputDir),
    generateSoonSchedule(extractedData, outputDir)
  ]);

  console.log('Generated files:', {
    shiftPattern,
    employees,
    soonSchedule
  });

  return {
    outputDir,
    shiftPatternTemplate: shiftPattern,
    employees: employees,
    soonSchedule: soonSchedule
  };
}

/**
 * Read generated JSON file
 * @param {string} filePath - Path to JSON file
 * @returns {Promise<Object>} Parsed JSON content
 */
export async function readGeneratedJSON(filePath) {
  const content = await fs.readFile(filePath, 'utf-8');
  return JSON.parse(content);
}

