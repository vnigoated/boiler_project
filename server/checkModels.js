// Test script to check Gemini models
import axios from 'axios';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRootEnv = path.join(__dirname, '..', '.env');

try {
  dotenv.config({ path: projectRootEnv });
} catch (e) {
  dotenv.config();
}

const GEMINI_API_KEY = process.env.VITE_GEMINI_API_KEY;

async function listModels() {
  try {
    console.log('Checking Gemini API key:', GEMINI_API_KEY ? 'Configured' : 'Missing');
    
    // First, get the list of all models
    const baseUrl = 'https://generativelanguage.googleapis.com/v1';
    const modelsResponse = await axios.get(`${baseUrl}/models`, {
      headers: {
        'x-goog-api-key': GEMINI_API_KEY
      }
    });

    console.log('\nAvailable Models:');
    console.log('----------------');
    
    const models = modelsResponse.data.models || [];
    for (const model of models) {
      console.log(`\nModel Name: ${model.name}`);
      console.log(`Display Name: ${model.displayName}`);
      console.log('Supported Generation Methods:', model.supportedGenerationMethods);
      console.log('Temperature Range:', model.temperatureRange);
      console.log('Token Limits:', {
        input: model.inputTokenLimit,
        output: model.outputTokenLimit
      });
    }

  } catch (error) {
    if (error.response?.data) {
      console.error('API Error:', JSON.stringify(error.response.data, null, 2));
    } else {
      console.error('Error:', error.message);
    }
  }
}

listModels();