import OpenAI from 'openai';
import dotenv from 'dotenv';
import { parseFile } from './tools/fileParser.js';
import { generateAllOutputs, readGeneratedJSON } from './tools/jsonGenerator.js';

dotenv.config();

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY
});

/**
 * System instructions for the schedule extraction agent
 */
const SYSTEM_INSTRUCTIONS = `You are a schedule extraction agent specialized in processing workforce management schedules. Your task is to extract and structure schedule information from uploaded files (spreadsheets or images) into three specific JSON formats.

Your responsibilities:
1. Analyze schedule files (spreadsheets or images) to identify:
   - Shift patterns and weekly templates
   - Employee information (names, emails if available)
   - Specific schedule instances with dates and assignments

2. Generate three JSON outputs:

   a) Shift Pattern Week Template:
      - Identify recurring shift patterns
      - Group shifts by week if patterns vary across weeks
      - For each shift, extract:
        * day_of_week (e.g., "Monday", "Tuesday")
        * shift_name (generate meaningful name from times if not present, e.g., "Morning Shift", "Evening Shift")
        * start_time (format: "HH:MM")
        * end_time (format: "HH:MM")
        * roles array with:
          - role_name
          - people_required (number)

   b) Employee Information:
      - Extract all unique employees from the schedule
      - For each employee, provide:
        * first_name
        * last_name
        * email (optional, may be missing)

   c) Schedule Conversion to Soon Format:
      - Convert the actual schedule with specific dates
      - For each scheduled shift, extract:
        * datetime (ISO 8601 format with timezone)
        * shift_name (generate if missing)
        * start_time (format: "HH:MM")
        * end_time (format: "HH:MM")
        * roles array (optional) with:
          - role_name (optional)
          - people_assigned array with first_name and last_name

Important guidelines:
- If shift names are missing, generate meaningful names based on start times (e.g., "08:00" -> "Morning Shift", "16:00" -> "Evening Shift")
- Distinguish between template patterns (recurring weekly patterns) and actual schedule instances (specific dates)
- Handle multiple weeks if patterns differ across weeks
- Extract employee names accurately, handling various name formats
- If roles are not specified, you may omit the roles array or infer from context
- Be precise with time formats and date conversions
- If information is missing, use null or omit optional fields rather than guessing`;

/**
 * Extract schedule information from file (without generating outputs)
 * @param {string} filePath - Path to uploaded file
 * @param {string} mimeType - MIME type of the file
 * @returns {Promise<Object>} Extracted schedule data
 */
export async function extractScheduleData(filePath, mimeType) {
  try {
    console.log('Starting extraction for file:', filePath, 'mimeType:', mimeType);
    
    // Parse the file
    const fileData = await parseFile(filePath, mimeType);
    console.log('File parsed successfully, type:', fileData.type);
    
    let extractedData = null;
    
    if (fileData.type === 'image') {
      console.log('Extracting from image...');
      extractedData = await extractFromImage(fileData);
    } else if (fileData.type === 'spreadsheet') {
      console.log('Extracting from spreadsheet...');
      extractedData = await extractFromSpreadsheet(fileData);
    } else if (fileData.type === 'pdf') {
      console.log('Extracting from PDF...');
      console.log('PDF text length:', fileData.text?.length || 0);
      extractedData = await extractFromPDF(fileData);
    } else {
      throw new Error(`Unsupported file type: ${fileData.type}`);
    }

    console.log('Extraction completed. Raw extracted data:', {
      hasData: !!extractedData,
      keys: extractedData ? Object.keys(extractedData) : [],
      weeksType: typeof extractedData?.weeks,
      weeksIsArray: Array.isArray(extractedData?.weeks),
      weeksLength: extractedData?.weeks?.length || 0
    });

    // Ensure the extracted data has the expected structure
    if (!extractedData) {
      console.error('Extracted data is null or undefined');
      throw new Error('Failed to extract data from file - extraction returned null');
    }

    // Normalize the data structure - ensure weeks, employees, and schedule arrays exist
    // But preserve the original data if it's already normalized
    const normalizedData = {
      weeks: Array.isArray(extractedData.weeks) 
        ? extractedData.weeks 
        : (extractedData.weeks ? [extractedData.weeks] : []),
      employees: Array.isArray(extractedData.employees) 
        ? extractedData.employees 
        : (extractedData.employees ? [extractedData.employees] : []),
      schedule: Array.isArray(extractedData.schedule) 
        ? extractedData.schedule 
        : (extractedData.schedule ? [extractedData.schedule] : [])
    };

    console.log('Normalized data:', {
      weeksCount: normalizedData.weeks.length,
      employeesCount: normalizedData.employees.length,
      scheduleCount: normalizedData.schedule.length,
      rawWeeksType: typeof extractedData.weeks,
      rawEmployeesType: typeof extractedData.employees,
      rawScheduleType: typeof extractedData.schedule
    });

    // Accept the data even if arrays are empty - the user can still review and confirm
    // Empty arrays are valid - they just mean no data was found
    return {
      success: true,
      extractedData: normalizedData
    };
  } catch (error) {
    console.error('Error extracting schedule data:', error);
    console.error('Error stack:', error.stack);
    throw error;
  }
}

/**
 * Format extracted data for human-readable display
 * @param {Object} extractedData - Extracted schedule data
 * @returns {string} Formatted text representation
 */
export function formatExtractedDataForDisplay(extractedData) {
  const weeks = extractedData.weeks || [];
  const employees = extractedData.employees || [];
  const schedule = extractedData.schedule || [];
  
  let formatted = '## 📋 Extracted Schedule Information\n\n';
  
  // Format Shift Patterns
  if (weeks.length > 0) {
    formatted += '### 🔄 Shift Pattern Templates\n\n';
    weeks.forEach((week, idx) => {
      formatted += `**Week ${week.week || idx + 1}**\n`;
      if (week.shifts && week.shifts.length > 0) {
        week.shifts.forEach((shift, shiftIdx) => {
          formatted += `${shiftIdx + 1}. **${shift.shift_name || 'Unnamed Shift'}**\n`;
          formatted += `   - Day: ${shift.day_of_week || 'N/A'}\n`;
          formatted += `   - Time: ${shift.start_time || 'N/A'} - ${shift.end_time || 'N/A'}\n`;
          if (shift.roles && shift.roles.length > 0) {
            formatted += `   - Roles:\n`;
            shift.roles.forEach(role => {
              formatted += `     • ${role.role_name || 'Unnamed Role'}: ${role.people_required || 0} required\n`;
            });
          }
          formatted += '\n';
        });
      }
      formatted += '\n';
    });
  }
  
  // Format Employees
  if (employees.length > 0) {
    formatted += '### 👥 Employees\n\n';
    employees.forEach((emp, idx) => {
      formatted += `${idx + 1}. ${emp.first_name || ''} ${emp.last_name || ''}`;
      if (emp.email) {
        formatted += ` (${emp.email})`;
      }
      formatted += '\n';
    });
    formatted += '\n';
  }
  
  // Format Schedule
  if (schedule.length > 0) {
    formatted += '### 📅 Schedule Instances\n\n';
    schedule.slice(0, 10).forEach((item, idx) => {
      formatted += `${idx + 1}. **${item.shift_name || 'Unnamed Shift'}**\n`;
      formatted += `   - Date: ${item.datetime ? new Date(item.datetime).toLocaleString() : 'N/A'}\n`;
      formatted += `   - Time: ${item.start_time || 'N/A'} - ${item.end_time || 'N/A'}\n`;
      if (item.roles && item.roles.length > 0) {
        formatted += `   - Assigned:\n`;
        item.roles.forEach(role => {
          if (role.people_assigned && role.people_assigned.length > 0) {
            formatted += `     • ${role.role_name || 'Unnamed Role'}: `;
            formatted += role.people_assigned.map(p => `${p.first_name || ''} ${p.last_name || ''}`).join(', ');
            formatted += '\n';
          }
        });
      }
      formatted += '\n';
    });
    if (schedule.length > 10) {
      formatted += `... and ${schedule.length - 10} more schedule instances\n\n`;
    }
  }
  
  return formatted;
}

/**
 * Process uploaded file and extract schedule information
 * @param {string} filePath - Path to uploaded file
 * @param {string} mimeType - MIME type of the file
 * @returns {Promise<Object>} Extracted schedule data in three JSON formats
 */
export async function processScheduleFile(filePath, mimeType) {
  try {
    // Parse the file
    const fileData = await parseFile(filePath, mimeType);
    
    let extractedData = null;
    
    if (fileData.type === 'image') {
      // Use Vision API for image processing
      extractedData = await extractFromImage(fileData);
    } else if (fileData.type === 'spreadsheet') {
      // Use GPT-4 with structured output for spreadsheet processing
      extractedData = await extractFromSpreadsheet(fileData);
    } else if (fileData.type === 'pdf') {
      // Use GPT-4 with structured output for PDF processing
      extractedData = await extractFromPDF(fileData);
    } else {
      throw new Error('Unsupported file type');
    }

    // Generate JSON outputs
    const outputPaths = await generateAllOutputs(extractedData);
    
    // Read the generated JSON files
    const outputs = {
      shiftPatternTemplate: await readGeneratedJSON(outputPaths.shiftPatternTemplate),
      employees: await readGeneratedJSON(outputPaths.employees),
      soonSchedule: await readGeneratedJSON(outputPaths.soonSchedule)
    };

    return {
      success: true,
      outputs,
      outputPaths
    };
  } catch (error) {
    console.error('Error processing schedule file:', error);
    throw error;
  }
}

/**
 * Extract schedule data from image using Vision API
 * @param {Object} imageData - Image data object with base64 and mimeType
 * @returns {Promise<Object>} Extracted schedule data
 */
async function extractFromImage(imageData) {
  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: SYSTEM_INSTRUCTIONS
        },
        {
          role: 'user',
          content: [
            {
              type: 'text',
              text: `Please analyze this schedule image and extract the schedule information. Return a JSON object with exactly these three keys:
1. "weeks" - an array of week objects, each with "week" (string like "1", "2") and "shifts" (array of shift objects with day_of_week, shift_name, start_time, end_time, roles)
2. "employees" - an array of employee objects with first_name, last_name, email (optional)
3. "schedule" - an array of schedule objects with datetime, shift_name, start_time, end_time, roles (optional with people_assigned)

Example structure:
{
  "weeks": [{"week": "1", "shifts": [...]}],
  "employees": [{"first_name": "...", "last_name": "...", "email": null}],
  "schedule": [{"datetime": "...", "shift_name": "...", ...}]
}`
            },
            {
              type: 'image_url',
              image_url: {
                url: `data:${imageData.mimeType};base64,${imageData.base64}`
              }
            }
          ]
        }
      ],
      response_format: {
        type: 'json_object'
      },
      max_tokens: 4000
    });

    const content = response.choices[0].message.content;
    const parsed = JSON.parse(content);
    
    // Validate and normalize the structure
    return {
      weeks: Array.isArray(parsed.weeks) ? parsed.weeks : (parsed.weeks ? [parsed.weeks] : []),
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : []
    };
  } catch (error) {
    console.error('Error extracting from image:', error);
    throw new Error(`Failed to extract data from image: ${error.message}`);
  }
}

/**
 * Extract schedule data from spreadsheet
 * @param {Object} spreadsheetData - Parsed spreadsheet data
 * @returns {Promise<Object>} Extracted schedule data
 */
async function extractFromSpreadsheet(spreadsheetData) {
  try {
    // Convert spreadsheet data to a readable text format
    const spreadsheetText = formatSpreadsheetForPrompt(spreadsheetData);

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: SYSTEM_INSTRUCTIONS
        },
        {
          role: 'user',
          content: `Please analyze this schedule spreadsheet data and extract the schedule information. Return a JSON object with exactly these three keys:
1. "weeks" - an array of week objects, each with "week" (string like "1", "2") and "shifts" (array of shift objects with day_of_week, shift_name, start_time, end_time, roles)
2. "employees" - an array of employee objects with first_name, last_name, email (optional)
3. "schedule" - an array of schedule objects with datetime, shift_name, start_time, end_time, roles (optional with people_assigned)

Example structure:
{
  "weeks": [{"week": "1", "shifts": [...]}],
  "employees": [{"first_name": "...", "last_name": "...", "email": null}],
  "schedule": [{"datetime": "...", "shift_name": "...", ...}]
}

Spreadsheet data:\n${spreadsheetText}`
        }
      ],
      response_format: {
        type: 'json_object'
      },
      max_tokens: 4000
    });

    const content = response.choices[0].message.content;
    const parsed = JSON.parse(content);
    
    // Validate and normalize the structure
    return {
      weeks: Array.isArray(parsed.weeks) ? parsed.weeks : (parsed.weeks ? [parsed.weeks] : []),
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : []
    };
  } catch (error) {
    console.error('Error extracting from spreadsheet:', error);
    throw new Error(`Failed to extract data from spreadsheet: ${error.message}`);
  }
}

/**
 * Extract schedule data from PDF
 * @param {Object} pdfData - Parsed PDF data with text content
 * @returns {Promise<Object>} Extracted schedule data
 */
async function extractFromPDF(pdfData) {
  try {
    console.log('Starting PDF extraction with OpenAI...');
    console.log('PDF data:', {
      hasText: !!pdfData.text,
      textLength: pdfData.text?.length || 0,
      numPages: pdfData.numPages,
      textPreview: pdfData.text?.substring(0, 200) || 'No text'
    });

    // Check if PDF has text content
    if (!pdfData.text || pdfData.text.trim().length === 0) {
      console.warn('PDF appears to have no text content - might be image-based PDF');
      // Still try to extract, but warn the model
    }

    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: SYSTEM_INSTRUCTIONS
        },
        {
          role: 'user',
          content: `Please analyze this schedule PDF document and extract the schedule information. Return a JSON object with exactly these three keys:
1. "weeks" - an array of week objects, each with "week" (string like "1", "2") and "shifts" (array of shift objects with day_of_week, shift_name, start_time, end_time, roles)
2. "employees" - an array of employee objects with first_name, last_name, email (optional)
3. "schedule" - an array of schedule objects with datetime, shift_name, start_time, end_time, roles (optional with people_assigned)

Example structure:
{
  "weeks": [{"week": "1", "shifts": [...]}],
  "employees": [{"first_name": "...", "last_name": "...", "email": null}],
  "schedule": [{"datetime": "...", "shift_name": "...", ...}]
}

PDF content (${pdfData.numPages || 1} pages):\n${pdfData.text || 'No text content found in PDF'}`
        }
      ],
      response_format: {
        type: 'json_object'
      },
      max_tokens: 4000
    });

    console.log('OpenAI response received');
    const content = response.choices[0].message.content;
    console.log('Response content length:', content?.length || 0);
    console.log('Response preview:', content?.substring(0, 200) || 'No content');
    
    const parsed = JSON.parse(content);
    console.log('Parsed JSON keys:', Object.keys(parsed));
    
    // Validate and normalize the structure
    const normalized = {
      weeks: Array.isArray(parsed.weeks) ? parsed.weeks : (parsed.weeks ? [parsed.weeks] : []),
      employees: Array.isArray(parsed.employees) ? parsed.employees : [],
      schedule: Array.isArray(parsed.schedule) ? parsed.schedule : []
    };
    
    console.log('Normalized PDF extraction:', {
      weeksCount: normalized.weeks.length,
      employeesCount: normalized.employees.length,
      scheduleCount: normalized.schedule.length
    });
    
    return normalized;
  } catch (error) {
    console.error('Error extracting from PDF:', error);
    console.error('Error details:', {
      message: error.message,
      stack: error.stack,
      pdfTextLength: pdfData.text?.length || 0,
      pdfNumPages: pdfData.numPages
    });
    throw new Error(`Failed to extract data from PDF: ${error.message}`);
  }
}

/**
 * Format spreadsheet data as text for the prompt
 * @param {Object} spreadsheetData - Parsed spreadsheet data
 * @returns {string} Formatted text representation
 */
function formatSpreadsheetForPrompt(spreadsheetData) {
  let text = '';
  
  for (const [sheetName, rows] of Object.entries(spreadsheetData.sheets)) {
    text += `\nSheet: ${sheetName}\n`;
    text += '---\n';
    
    // Convert rows to a table-like format
    for (const row of rows) {
      if (row && row.length > 0) {
        text += row.map(cell => cell !== null ? String(cell) : '').join(' | ') + '\n';
      }
    }
    text += '\n';
  }
  
  return text;
}

/**
 * Refine extraction based on user feedback
 * @param {Object} originalData - Original extracted data
 * @param {Object} feedbackData - Feedback data with type, feedback text, and current data
 * @returns {Promise<Object>} Refined data
 */
export async function refineExtraction(originalData, feedbackData) {
  const { type, feedback, currentData } = feedbackData;
  
  let prompt = '';
  let dataToRefine = '';
  
  if (type === 'shiftPatterns') {
    prompt = `The user has provided feedback on the extracted shift patterns. Please refine the data based on their feedback.
    
Original extracted data context:
${JSON.stringify(originalData, null, 2)}

Current shift patterns:
${JSON.stringify(currentData, null, 2)}

User feedback: ${feedback}

Please return a JSON object with the refined "weeks" array containing the corrected shift patterns.`;
    dataToRefine = JSON.stringify(currentData, null, 2);
  } else if (type === 'employees') {
    prompt = `The user has provided feedback on the extracted employee list. Please refine the data based on their feedback.
    
Original extracted data context:
${JSON.stringify(originalData, null, 2)}

Current employees:
${JSON.stringify(currentData, null, 2)}

User feedback: ${feedback}

Please return a JSON object with the refined "employees" array containing the corrected employee information.`;
    dataToRefine = JSON.stringify(currentData, null, 2);
  } else if (type === 'schedule') {
    prompt = `The user has provided feedback on the extracted schedule instances. Please refine the data based on their feedback.
    
Original extracted data context:
${JSON.stringify(originalData, null, 2)}

Current schedule:
${JSON.stringify(currentData, null, 2)}

User feedback: ${feedback}

Please return a JSON object with the refined "schedule" array containing the corrected schedule instances.`;
    dataToRefine = JSON.stringify(currentData, null, 2);
  }

  try {
    const response = await openai.chat.completions.create({
      model: 'gpt-4o',
      messages: [
        {
          role: 'system',
          content: SYSTEM_INSTRUCTIONS + '\n\nYou are helping refine extracted schedule data based on user feedback. Return only valid JSON matching the expected structure.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      response_format: {
        type: 'json_object'
      },
      max_tokens: 4000
    });

    const content = response.choices[0].message.content;
    return JSON.parse(content);
  } catch (error) {
    console.error('Error refining extraction:', error);
    // Return current data if refinement fails
    return currentData;
  }
}

/**
 * Chat with the agent (for interactive chat functionality)
 * @param {Array} messages - Chat messages
 * @returns {Promise<Object>} Agent response
 */
export async function chatWithAgent(messages) {
  const response = await openai.chat.completions.create({
    model: 'gpt-4o',
    messages: [
      {
        role: 'system',
        content: SYSTEM_INSTRUCTIONS + '\n\nYou can also answer questions about schedule extraction and help users understand the process.'
      },
      ...messages
    ],
    max_tokens: 2000
  });

  return {
    role: 'assistant',
    content: response.choices[0].message.content
  };
}

