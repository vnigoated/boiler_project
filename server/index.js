import express from 'express';
import cors from 'cors';
import pg from 'pg';
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import Twilio from 'twilio';
import fetch from 'node-fetch';
import fs from 'fs';
import { parse as parseCsv } from 'csv-parse/sync';

const app = express();
const PORT = process.env.PORT || 3001;

// Configure CORS with specific options
const corsOptions = {
  origin: ['http://localhost:5173', 'http://localhost:3000'], // Add your frontend URLs
  methods: ['GET', 'POST'],
  allowedHeaders: ['Content-Type']
};

// Load environment variables (load .env from project root even if cwd differs)
// Compute __dirname equivalent for ESM
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRootEnv = path.join(__dirname, '..', '.env');
try {
  dotenv.config({ path: projectRootEnv });
} catch (e) {
  // fallback to default
  dotenv.config();
}

// Gemini (Vertex AI) API key expected in env: VITE_GEMINI_API_KEY
// Read env vars and strip optional surrounding quotes (helps when .env values are quoted)
function stripQuotes(s) {
  if (!s) return '';
  return s.replace(/^"|"$/g, '').replace(/^'|'$/g, '');
}

const GEMINI_API_KEY = stripQuotes(process.env.VITE_GEMINI_API_KEY || '');
const GEMINI_PROJECT_ID = stripQuotes(process.env.GEMINI_PROJECT_ID || process.env.GOOGLE_CLOUD_PROJECT || '');

// Twilio configuration (set TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_FROM, ALERT_PHONE_TO in env)
const TWILIO_ACCOUNT_SID = process.env.TWILIO_ACCOUNT_SID || '';
const TWILIO_AUTH_TOKEN = process.env.TWILIO_AUTH_TOKEN || '';
const TWILIO_FROM = process.env.TWILIO_FROM || '';
const ALERT_PHONE_TO = process.env.ALERT_PHONE_TO || '';

let twilioClient = null;
if (TWILIO_ACCOUNT_SID && TWILIO_AUTH_TOKEN) {
  try {
    twilioClient = Twilio(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN);
  } catch (e) {
    console.error('Failed to initialize Twilio client:', e.message || e);
    twilioClient = null;
  }
}

// Log the presence of key config at startup for easier debugging
console.log('Server env check:');
console.log(' - GEMINI_API_KEY configured:', !!GEMINI_API_KEY);
console.log(' - GEMINI_PROJECT_ID configured:', !!GEMINI_PROJECT_ID);
console.log(' - TWILIO configured:', !!twilioClient);

// Middleware
app.use(cors(corsOptions));
app.use(express.json());

// Create API router with debugging
const apiRouter = express.Router();
apiRouter.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.baseUrl}${req.path}`);
  next();
});

// Test endpoint to verify server is working
apiRouter.get('/test', (req, res) => {
  res.json({ success: true, message: 'API server is working' });
});

// List available Gemini models
apiRouter.get('/list-models', async (req, res) => {
  try {
    if (!GEMINI_API_KEY) {
      return res.status(500).json({ success: false, message: 'Gemini API key not configured' });
    }

    const url = 'https://generativelanguage.googleapis.com/v1beta/models';
    const response = await axios.get(url, {
      headers: {
        'x-goog-api-key': GEMINI_API_KEY
      }
    });

    console.log('Available models:', response.data);
    res.json({ 
      success: true, 
      models: response.data.models || [] 
    });
  } catch (error) {
    console.error('Error listing models:', error.response?.data || error.message);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to list models',
      error: error.response?.data || error.message
    });
  }
});

app.use('/api', apiRouter);

// Serve built frontend if present (single-container deployment)
try {
  const distPath = path.join(__dirname, '..', 'dist');
  if (fs.existsSync(distPath)) {
    console.log('Serving static frontend from', distPath);
    app.use(express.static(distPath));

    // Fallback to index.html for client-side routing (avoid intercepting /api)
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }
} catch (e) {
  console.warn('Error while configuring static frontend serving:', e.message || e);
}

// Database connection variable
let dbPool = null;

// CSV cache (fallback data source when DB is not connected)
let csvCache = {
  loaded: false,
  rowsRaw: [], // original rows as parsed
  rowsNormalized: [] // normalized fields for API
};

function normalizeCsvRow(row) {
  const time = row['Time'] || null;
  // Header appears as 'Avg   Current  ( A )' with multiple spaces; access by exact key
  const avgCurrentRaw = row['Avg   Current  ( A )'];
  const avg_current_a = avgCurrentRaw !== undefined && avgCurrentRaw !== '' ? Number(avgCurrentRaw) : null;

  return { time, avg_current_a };
}

function loadCsvIfNeeded() {
  if (csvCache.loaded) return;
  try {
    const csvPath = path.join(__dirname, 'Chiller-2-cleaned.csv');
    const content = fs.readFileSync(csvPath, 'utf8');
    const rows = parseCsv(content, {
      columns: true,
      skip_empty_lines: true,
      trim: true
    });
    csvCache.rowsRaw = rows;
    csvCache.rowsNormalized = rows.map(normalizeCsvRow).filter(r => r.time);
    csvCache.loaded = true;
    console.log(`Loaded CSV fallback: ${csvCache.rowsNormalized.length} rows`);
  } catch (e) {
    console.warn('Failed to load CSV fallback data:', e.message || e);
    csvCache = { loaded: false, rowsRaw: [], rowsNormalized: [] };
  }
}

// OpenWeather API configuration
const OPENWEATHER_API_KEY = '703e47ca759b463f1f2b4aa4bfb4a6ca'; // <-- Put your key here
const PUNE_COORDS = { lat: 18.5204, lon: 73.8567 };

// Database connection endpoint
apiRouter.post('/connect', async (req, res) => {
  try {
    const { host, port, database, username, password } = req.body;

    // Close existing connection if any
    if (dbPool) {
      await dbPool.end();
    }

    // Determine which password to use. If the frontend sent an empty
    // password (we intentionally don't include secrets in the UI),
    // fall back to an environment variable stored on the server.
    const envDbPassword = stripQuotes(process.env.DB_PASSWORD || process.env.PG_PASSWORD || '');
    const passwordToUse = (password && String(password).length > 0) ? password : envDbPassword;

    // Create new connection pool using server-side secret when available
    dbPool = new pg.Pool({
      user: username,
      host: host,
      database: database,
      password: passwordToUse,
      port: port,
      ssl: false,
      max: 10,
      idleTimeoutMillis: 30000,
    });

    // Test connection
    const testQuery = await dbPool.query('SELECT NOW()');
    res.json({
      success: true,
      message: 'Connected successfully',
      timestamp: testQuery.rows[0].now,
    });
  } catch (error) {
    console.error('Database connection error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get data with pagination
apiRouter.get('/data/:page', async (req, res) => {
  try {
    // Fallback to CSV if DB is not connected
    if (!dbPool) {
      loadCsvIfNeeded();
      if (!csvCache.loaded) {
        return res.status(500).json({ success: false, message: 'No data source available' });
      }

      const page = parseInt(req.params.page) || 0;
      const limit = 20;
      const offset = page * limit;

      const totalRecords = csvCache.rowsRaw.length;
      const slice = csvCache.rowsRaw.slice(offset, offset + limit);

      return res.json({
        success: true,
        data: slice,
        currentPage: page,
        totalRecords,
        hasMore: (offset + limit) < totalRecords,
      });
    }

    const page = parseInt(req.params.page) || 0;
    const limit = 20;
    const offset = page * limit;

    // Get total count
    const countResult = await dbPool.query('SELECT COUNT(*) FROM chiller_data');
    const totalRecords = parseInt(countResult.rows[0].count);

    // Get paginated data
    const dataResult = await dbPool.query(
      'SELECT * FROM chiller_data ORDER BY id LIMIT $1 OFFSET $2',
      [limit, offset]
    );

    res.json({
      success: true,
      data: dataResult.rows,
      currentPage: page,
      totalRecords: totalRecords,
      hasMore: (offset + limit) < totalRecords,
    });
  } catch (error) {
    console.error('Data fetch error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get chart data (Time and Avg_Current)
apiRouter.get('/chart-data', async (req, res) => {
  try {
    // Fallback to CSV if DB is not connected
    if (!dbPool) {
      loadCsvIfNeeded();
      if (!csvCache.loaded) {
        return res.status(500).json({ success: false, message: 'No data source available' });
      }

      const data = csvCache.rowsNormalized
        .slice(0, 100)
        .map(r => ({ time: r.time, avg_current_a: r.avg_current_a }));
      return res.json({ success: true, data });
    }

    const result = await dbPool.query(
      'SELECT time, avg_current_a FROM chiller_data ORDER BY time LIMIT 100'
    );

    res.json({ success: true, data: result.rows });
  } catch (error) {
    console.error('Chart data fetch error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Get weather data for Pune
apiRouter.get('/weather', async (req, res) => {
  try {
    // Current weather
    const currentWeatherResponse = await axios.get(
      `https://api.openweathermap.org/data/2.5/weather?lat=${PUNE_COORDS.lat}&lon=${PUNE_COORDS.lon}&appid=${OPENWEATHER_API_KEY}&units=metric`
    );

    // 24-hour forecast (3-hour intervals, 8 entries = 24 hours)
    const forecastResponse = await axios.get(
      `https://api.openweathermap.org/data/2.5/forecast?lat=${PUNE_COORDS.lat}&lon=${PUNE_COORDS.lon}&appid=${OPENWEATHER_API_KEY}&units=metric&cnt=8`
    );

    res.json({
      success: true,
      current: {
        temperature: Math.round(currentWeatherResponse.data.main.temp),
        humidity: currentWeatherResponse.data.main.humidity,
        description: currentWeatherResponse.data.weather[0].description,
        icon: currentWeatherResponse.data.weather[0].icon,
      },
      forecast: forecastResponse.data.list.map(item => ({
        time: new Date(item.dt * 1000).toLocaleTimeString('en-US', { hour: 'numeric', hour12: true }),
        temperature: Math.round(item.main.temp),
        icon: item.weather[0].icon,
      })),
    });
  } catch (error) {
    console.error('Weather fetch error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch weather data' });
  }
});

// Utility: call Gemini (Vertex AI) via REST API to generate a maintenance report
async function callGemini(prompt) {
  if (!GEMINI_API_KEY) {
    throw new Error('Gemini API key not configured');
  }

  const url = 'https://generativelanguage.googleapis.com/v1/models/gemini-2.5-pro:generateContent';
  
  const body = {
    contents: [{
      parts: [{
        text: prompt
      }]
    }],
    generationConfig: {
      temperature: 0.3,         // Very focused responses
      maxOutputTokens: 256,     // Small chunks to avoid truncation
      topP: 0.5,               // Very selective sampling
      topK: 10                 // Limited vocabulary for conciseness
    }
  };

  try {
    const headers = {
      'Content-Type': 'application/json',
      'x-goog-api-key': GEMINI_API_KEY,
    };

    console.log('Sending request to Gemini API...');
    const response = await axios.post(url, body, { headers });
    
    if (!response.data) {
      throw new Error('Empty response from Gemini API');
    }
    
    // Parse Gemini API response
    console.log('Parsing Gemini response:', JSON.stringify(response.data, null, 2));
    
    if (response.data.promptFeedback && response.data.promptFeedback.blockReason) {
      throw new Error(`Content blocked: ${response.data.promptFeedback.blockReason}`);
    }

    let responseData = response.data;

    // Check if response indicates max tokens was reached
    if (responseData.candidates?.[0]?.finishReason === 'MAX_TOKENS') {
      // Try again with a smaller max token limit
      console.log('Hit token limit, retrying with smaller limit...');
      const retryBody = {
        ...body,
        generationConfig: {
          ...body.generationConfig,
          maxOutputTokens: 512, // Further reduce token limit
          temperature: 0.5 // Reduce temperature for more focused response
        }
      };
      const retryResponse = await axios.post(url, retryBody, { headers });
      responseData = retryResponse.data;
    }

    const candidates = responseData.candidates || [];
    if (candidates.length === 0) {
      throw new Error('No candidates in Gemini API response');
    }

    const content = candidates[0].content;
    if (!content) {
      throw new Error('No content in Gemini API response');
    }

    // Handle missing text content by generating a summary from available metadata
    if (!content.parts || !content.parts[0] || !content.parts[0].text) {
      // If we have token count info, use it in the error message
      const tokenInfo = response.data.usageMetadata
        ? `(Used ${response.data.usageMetadata.promptTokenCount} prompt tokens, ${response.data.usageMetadata.thoughtsTokenCount} generation tokens)`
        : '';
      
      throw new Error(`Response truncated or incomplete ${tokenInfo}. Please try with a shorter prompt.`);
    }

    return content.parts[0].text;
  } catch (error) {
    if (error.response) {
      // The request was made and the server responded with a status code
      // that falls out of the range of 2xx
      console.error('Gemini API error response:', {
        status: error.response.status,
        data: error.response.data
      });
      throw new Error(`Gemini API error: ${error.response.status} - ${JSON.stringify(error.response.data)}`);
    } else if (error.request) {
      // The request was made but no response was received
      console.error('No response from Gemini API:', error.request);
      throw new Error('No response from Gemini API');
    } else {
      // Something happened in setting up the request that triggered an Error
      console.error('Error making Gemini API request:', error.message);
      throw error;
    }
  }
}

// Endpoint: generate maintenance/report using Gemini
apiRouter.post('/maintenance-report', async (req, res) => {
  let responseSent = false;
  
  try {
    const { lookbackMinutes = 60 } = req.body || {};
    console.log('Generating report for lookback:', lookbackMinutes, 'minutes');

    // 1. Validate API key
    if (!GEMINI_API_KEY) {
      console.error('Gemini API key not configured');
      res.status(500).json({ 
        success: false, 
        message: 'Gemini API key not configured' 
      });
      return;
    }

    // 2. Try to fetch Flask data
    let systemData = {
      chartData: [],
      efficiency: null,
      impacts: {},
      hasFlaskData: false
    };

    try {
      console.log('Fetching data from Flask server...');
      const flaskResponse = await fetch('http://localhost:5000/api/chart-data');
      
      if (flaskResponse.ok) {
        const flaskData = await flaskResponse.json();
        console.log('Got Flask data:', flaskData.length, 'records');
        
        if (flaskData && flaskData.length > 0) {
          const latest = flaskData[flaskData.length - 1];
          systemData = {
            chartData: flaskData,
            efficiency: latest.efficiency_percent,
            impacts: latest.ranked_effects || {},
            hasFlaskData: true
          };
        }
      }
    } catch (flaskError) {
      console.warn('Flask data fetch failed:', flaskError);
    }

    // 3. Generate report
    console.log('Generating maintenance report...');
    let report;

    try {
      if (!systemData.hasFlaskData) {
        report = await callGemini('HVAC System: No real-time data available. What should users check manually?');
      } else {
        // Get basic status (shortest possible prompt)
        const status = await callGemini(`HVAC ${systemData.efficiency}% efficient: good/bad?`);
        
        // Get focused recommendation based on efficiency
        const recommend = await callGemini(`${systemData.efficiency}% HVAC efficiency. One key fix?`);
        
        report = status + '\n\n' + recommend;
        
        // Add impact analysis if available (in a separate try block)
        if (Object.keys(systemData.impacts).length > 0) {
          try {
            const topImpact = Object.entries(systemData.impacts)[0];
            const impact = await callGemini(
              `HVAC impact: ${topImpact[0]} (${topImpact[1]}). Why important?`
            );
            report += '\n\n' + impact;
          } catch (impactError) {
            console.warn('Impact analysis failed:', impactError);
          }
        }
      }
    } catch (genError) {
      console.error('Report generation error:', genError);
      throw genError;
    }
    
    console.log('Report generated successfully');

    // 4. Send success response
    res.json({
      success: true,
      report,
      timestamp: new Date().toISOString(),
      chartData: systemData.chartData,
      currentEfficiency: systemData.efficiency,
      rankedEffects: systemData.impacts,
      hasFlaskData: systemData.hasFlaskData
    });

    // 5. Send alert if needed (after response)
    if (systemData.hasFlaskData && systemData.efficiency < 75 && twilioClient && ALERT_PHONE_TO) {
      try {
        const alertMsg = `🚨 ALERT: Low HVAC Efficiency (${systemData.efficiency}%)\n\n${
          Object.entries(systemData.impacts)
            .slice(0, 1)
            .map(([factor, impact]) => `${factor}: ${impact}`)
            .join('\n')
        }`;
        await sendSms(ALERT_PHONE_TO, alertMsg);
      } catch (smsErr) {
        console.error('Failed to send alert SMS:', smsErr);
      }
    }

  } catch (error) {
    console.error('Maintenance report error:', error);
    res.status(500).json({ 
      success: false, 
      message: error.message || 'Failed to generate maintenance report',
      timestamp: new Date().toISOString()
    });
  }
});

// Send SMS via Twilio
async function sendSms(to, body) {
  if (!twilioClient) throw new Error('Twilio client not configured');
  return twilioClient.messages.create({ from: TWILIO_FROM, to, body });
}

// Endpoint: send alert SMS manually
apiRouter.post('/send-alert', async (req, res) => {
  try {
    const { to = ALERT_PHONE_TO, message } = req.body || {};
    if (!to) return res.status(400).json({ success: false, message: 'No recipient configured' });
    if (!message) return res.status(400).json({ success: false, message: 'No message provided' });

    const sent = await sendSms(to, message);
    res.json({ success: true, sid: sent.sid });
  } catch (error) {
    console.error('Send alert error:', error);
    res.status(500).json({ success: false, message: error.message });
  }
});

// Periodic alert checker: looks for chiller_data rows exceeding thresholds and sends SMS
const ALERT_CHECK_INTERVAL_MS = parseInt(process.env.ALERT_CHECK_INTERVAL_MS || '60000', 10);
const DEFAULT_THRESHOLDS = {
  avg_current_a: parseFloat(process.env.THRESHOLD_AVG_CURRENT_A || '50'),
  temperature_c: parseFloat(process.env.THRESHOLD_TEMPERATURE_C || '40'),
};

async function checkAlertsAndNotify() {
  try {
    if (!dbPool) return;
    // Example: fetch latest row
    const result = await dbPool.query('SELECT * FROM chiller_data ORDER BY time DESC LIMIT 1');
    if (!result.rows || result.rows.length === 0) return;
    const row = result.rows[0];

    const issues = [];
    if (row.avg_current_a && row.avg_current_a > DEFAULT_THRESHOLDS.avg_current_a) {
      issues.push(`High current: avg_current_a=${row.avg_current_a}`);
    }
    if (row.temperature_c && row.temperature_c > DEFAULT_THRESHOLDS.temperature_c) {
      issues.push(`High temperature: temperature_c=${row.temperature_c}`);
    }

    if (issues.length > 0 && ALERT_PHONE_TO) {
      const msg = `ALERT: ${issues.join('; ')} at ${row.time}`;
      try {
        await sendSms(ALERT_PHONE_TO, msg);
        console.log('Alert sent:', msg);
      } catch (smsErr) {
        console.error('Failed to send alert SMS:', smsErr.message || smsErr);
      }
    }
  } catch (err) {
    console.error('Alert checker error:', err.message || err);
  }
}

setInterval(checkAlertsAndNotify, ALERT_CHECK_INTERVAL_MS);

// Add middleware to log requests
app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} ${req.method} ${req.path}`);
  next();
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
