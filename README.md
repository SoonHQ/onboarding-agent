# Schedule Extraction Agent

This project is a microservice designed to assist users in onboarding schedules into the "Soon" workforce management (WFM) software. Utilizing OpenAI's Agent SDK and ChatKit, the agent interacts with users through a chat interface, accepting schedule inputs in the form of spreadsheets or images. It processes these inputs to extract and generate three specific JSON outputs:

1. **Shift Pattern Week Template**: A JSON representation of the weekly shift patterns, accommodating variations across multiple weeks.
2. **Employee Information**: A JSON list detailing employee data extracted from the schedules.
3. **Schedule Conversion to Soon Format**: A JSON mapping of the current schedule into the format required by the Soon WFM software.

## Features

- **File Upload via Chat Interface**: Users can upload spreadsheets (.xlsx, .csv), PDF files (.pdf), or images (.png, .jpg) directly through the chat window.
- **Intelligent Data Extraction**: The agent processes uploaded files using OpenAI's vision and analysis capabilities to extract shift patterns, employee information, and schedule details.
- **JSON Output Generation**: The extracted data is structured into JSON formats suitable for further processing and integration with the Soon WFM software.

## Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- OpenAI API key

## Installation

1. **Clone the Repository**:
   ```bash
   git clone <repository-url>
   cd onboarding-agent
   ```

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Create a `.env` file in the root directory:
   ```bash
   cp .env.example .env
   ```
   Then edit `.env` and add your OpenAI API key:
   ```
   OPENAI_API_KEY=your_openai_api_key_here
   PORT=3000
   ```

## Usage

1. **Start the Server**:
   ```bash
   npm start
   ```
   Or for development with auto-reload:
   ```bash
   npm run dev
   ```

2. **Access the Application**:
   Open your web browser and navigate to `http://localhost:3000`.

3. **Upload Schedule Files**:
   - Use the chat interface to upload your schedule files (spreadsheets, PDFs, or images).
   - The agent will process the uploaded files and extract the relevant information.

4. **Receive Processed Outputs**:
   - The agent will provide three JSON outputs:
     - Shift pattern week template(s)
     - Employee information
     - Schedule conversion to Soon format
   - You can download these JSON files for further processing.

## JSON Output Formats

### 1. Shift Pattern Week Template

This output represents the weekly shift patterns. If different shifts occur on different weeks, multiple week templates will be generated.

```json
[
  {
    "week": "1",
    "shifts": [
      {
        "day_of_week": "Monday",
        "shift_name": "Morning Shift",
        "start_time": "08:00",
        "end_time": "16:00",
        "roles": [
          {
            "role_name": "Cashier",
            "people_required": 2
          },
          {
            "role_name": "Stock Clerk",
            "people_required": 1
          }
        ]
      },
      {
        "day_of_week": "Tuesday",
        "shift_name": "Afternoon Shift",
        "start_time": "12:00",
        "end_time": "20:00",
        "roles": [
          {
            "role_name": "Cashier",
            "people_required": 2
          }
        ]
      }
    ]
  },
  {
    "week": "2",
    "shifts": [
      {
        "day_of_week": "Monday",
        "shift_name": "Evening Shift",
        "start_time": "16:00",
        "end_time": "00:00",
        "roles": [
          {
            "role_name": "Cashier",
            "people_required": 2
          }
        ]
      }
    ]
  }
]
```

### 2. Employee Information

A list of employees extracted from the schedule.

```json
[
  {
    "first_name": "John",
    "last_name": "Doe",
    "email": "john.doe@example.com"
  },
  {
    "first_name": "Jane",
    "last_name": "Smith",
    "email": null
  }
]
```

### 3. Schedule Conversion to Soon Format

The exact conversion from the current schedule to Soon schedule format, including specific dates and assigned personnel.

```json
[
  {
    "datetime": "2025-11-06T08:00:00Z",
    "shift_name": "Morning Shift",
    "start_time": "08:00",
    "end_time": "16:00",
    "roles": [
      {
        "role_name": "Cashier",
        "people_assigned": [
          {
            "first_name": "John",
            "last_name": "Doe"
          },
          {
            "first_name": "Jane",
            "last_name": "Smith"
          }
        ]
      },
      {
        "role_name": "Stock Clerk",
        "people_assigned": [
          {
            "first_name": "Alice",
            "last_name": "Johnson"
          }
        ]
      }
    ]
  },
  {
    "datetime": "2025-11-07T12:00:00Z",
    "shift_name": "Afternoon Shift",
    "start_time": "12:00",
    "end_time": "20:00",
    "roles": [
      {
        "role_name": "Cashier",
        "people_assigned": [
          {
            "first_name": "Michael",
            "last_name": "Brown"
          }
        ]
      }
    ]
  }
]
```

## Project Structure

```
onboarding-agent/
├── package.json
├── .env.example
├── .gitignore
├── README.md
├── server/
│   ├── index.js              # Express server with ChatKit integration
│   ├── agent.js              # OpenAI Agent SDK configuration
│   ├── tools/
│   │   ├── fileParser.js     # Handle spreadsheet/image parsing
│   │   └── jsonGenerator.js  # Generate the 3 JSON outputs
│   └── routes/
│       └── api.js            # API endpoints for file uploads
├── public/
│   └── index.html            # ChatKit UI integration
└── output/                   # Generated JSON files (gitignored)
```

## Dependencies

- **@openai/agent-sdk**: OpenAI Agent SDK for building intelligent agents
- **express**: Web framework for Node.js
- **multer**: Middleware for handling file uploads
- **xlsx**: Library for parsing Excel files
- **sharp**: Image processing library
- **openai**: Official OpenAI Node.js SDK
- **dotenv**: Environment variable management

## Development

The project uses ES modules. Make sure your Node.js version supports ES modules (v18+).

## Contributing

Contributions are welcome! Please fork the repository and submit a pull request with your changes.

## License

This project is licensed under the MIT License.

## References

- [OpenAI ChatKit Documentation](https://platform.openai.com/docs/guides/chatkit)
- [OpenAI Agent SDK Documentation](https://platform.openai.com/docs/guides/agents)

