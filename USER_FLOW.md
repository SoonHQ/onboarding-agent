# User Flow Diagram

## Schedule Extraction Agent - User Flow

```mermaid
flowchart TD
    Start([User Opens Application]) --> Welcome[Welcome Screen<br/>Agent introduces capabilities]
    Welcome --> UploadChoice{User Action}
    
    UploadChoice -->|Upload File| FileUpload[User Uploads File<br/>.xlsx, .csv, .pdf, .png, .jpg]
    UploadChoice -->|Type Message| ChatMessage[User Types Message]
    
    FileUpload --> ProcessFile[Server Processes File<br/>Extracts Schedule Data]
    ProcessFile --> ExtractData{File Type?}
    
    ExtractData -->|Image| VisionAPI[OpenAI Vision API<br/>Extract from Image]
    ExtractData -->|Spreadsheet| SpreadsheetAPI[OpenAI GPT-4o<br/>Extract from Spreadsheet]
    ExtractData -->|PDF| PDFAPI[OpenAI GPT-4o<br/>Extract from PDF]
    
    VisionAPI --> NormalizeData[Normalize Extracted Data<br/>weeks, employees, schedule]
    SpreadsheetAPI --> NormalizeData
    PDFAPI --> NormalizeData
    
    NormalizeData --> Step1[Step 1: Shift Patterns<br/>Display Extracted Shift Patterns]
    
    Step1 --> EditShiftPatterns{User Reviews<br/>Shift Patterns}
    EditShiftPatterns -->|Edit/Add/Remove| EditShifts[User Edits Table<br/>Adds/Removes Shifts]
    EditShifts --> ConfirmShiftPatterns[User Confirms<br/>Shift Patterns]
    EditShiftPatterns -->|Provide Feedback| Feedback1[User Provides<br/>Optional Feedback]
    Feedback1 --> Refine1[Agent Refines<br/>Based on Feedback]
    Refine1 --> ConfirmShiftPatterns
    EditShiftPatterns -->|Reject| Reject1[Reject Extraction<br/>Start Over]
    Reject1 --> UploadChoice
    
    ConfirmShiftPatterns --> Step2[Step 2: Employees<br/>Display Extracted Employees]
    
    Step2 --> EditEmployees{User Reviews<br/>Employee List}
    EditEmployees -->|Edit/Add/Remove| EditEmps[User Edits Table<br/>Adds/Removes Employees]
    EditEmps --> ConfirmEmployees[User Confirms<br/>Employees]
    EditEmployees -->|Provide Feedback| Feedback2[User Provides<br/>Optional Feedback]
    Feedback2 --> Refine2[Agent Refines<br/>Based on Feedback]
    Refine2 --> ConfirmEmployees
    
    ConfirmEmployees --> Step3[Step 3: Schedule Instances<br/>Display Extracted Schedule]
    
    Step3 --> EditSchedule{User Reviews<br/>Schedule Instances}
    EditSchedule -->|Edit/Remove| EditSched[User Edits Table<br/>Removes Schedule Items]
    EditSched --> ConfirmSchedule[User Confirms<br/>Schedule]
    EditSchedule -->|Provide Feedback| Feedback3[User Provides<br/>Optional Feedback]
    Feedback3 --> Refine3[Agent Refines<br/>Based on Feedback]
    Refine3 --> ConfirmSchedule
    
    ConfirmSchedule --> GenerateJSON[Generate Final JSON Files<br/>shift-pattern-template.json<br/>employees.json<br/>soon-schedule.json]
    
    GenerateJSON --> DisplayOutputs[Display JSON Outputs<br/>in Chat Interface]
    DisplayOutputs --> Download{User Downloads<br/>JSON Files?}
    Download -->|Yes| DownloadFiles[Download JSON Files]
    Download -->|No| End([End])
    DownloadFiles --> End
    
    ChatMessage --> ChatAPI[OpenAI Chat API<br/>Process User Message]
    ChatAPI --> ChatResponse[Display Agent Response]
    ChatResponse --> UploadChoice
    
    style Start fill:#667eea,stroke:#764ba2,color:#fff
    style End fill:#28a745,stroke:#218838,color:#fff
    style Step1 fill:#fff3cd,stroke:#ffc107
    style Step2 fill:#fff3cd,stroke:#ffc107
    style Step3 fill:#fff3cd,stroke:#ffc107
    style GenerateJSON fill:#d1ecf1,stroke:#0c5460
    style DownloadFiles fill:#d4edda,stroke:#155724
```

## Detailed Flow Steps

### 1. Initial Interaction
- User opens the application in browser
- Agent displays welcome message explaining capabilities
- User can either upload a file or type a message

### 2. File Upload & Processing
- User uploads schedule file (spreadsheet, PDF, or image)
- Server receives file and determines type
- File is processed using appropriate OpenAI API:
  - **Images**: Vision API (GPT-4o with vision)
  - **Spreadsheets**: GPT-4o with structured output
  - **PDFs**: GPT-4o with text extraction

### 3. Data Extraction
- OpenAI extracts three types of data:
  - **Shift Pattern Templates**: Weekly recurring shift patterns
  - **Employee Information**: Names and emails
  - **Schedule Instances**: Specific dated schedule entries
- Data is normalized into consistent structure

### 4. Three-Step Confirmation Process

#### Step 1: Shift Patterns
- Display extracted shift patterns in editable table
- User can:
  - Edit shift details (day, name, times)
  - Add new shifts
  - Remove shifts
  - Provide feedback for agent refinement
- User confirms to proceed

#### Step 2: Employees
- Display extracted employee list in editable table
- User can:
  - Edit employee information
  - Add new employees
  - Remove employees
  - Provide feedback for agent refinement
- User confirms to proceed

#### Step 3: Schedule Instances
- Display extracted schedule instances in editable table
- User can:
  - Edit schedule details
  - Remove schedule items
  - Provide feedback for agent refinement
- User confirms to proceed

### 5. Final Output Generation
- After all three steps are confirmed:
  - Generate three JSON files:
    1. `shift-pattern-template.json`
    2. `employees.json`
    3. `soon-schedule.json`
  - Display JSON outputs in chat interface
  - Provide download links for each file

### 6. Alternative Flows
- **Chat Interaction**: User can type messages to ask questions or get help
- **Rejection**: User can reject extraction at any step and start over
- **Feedback Loop**: User can provide feedback at each step for agent refinement

## Key Features

- **Multi-format Support**: Handles spreadsheets, PDFs, and images
- **Interactive Editing**: Users can edit extracted data before confirmation
- **Agent Refinement**: AI can refine extraction based on user feedback
- **Progressive Confirmation**: Three-step process ensures accuracy
- **Download Outputs**: Final JSON files available for download


