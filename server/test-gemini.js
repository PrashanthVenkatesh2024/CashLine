import { GoogleGenAI } from '@google/genai'

// Hardcoded to bypass any .env issues
const API_KEY = 'AIzaSyDEW-aekie7UVFFDECSsQmDoNqyCpbnuuk'

console.log('Using key:', API_KEY.substring(0, 12) + '...')

try {
  const ai = new GoogleGenAI({ apiKey: API_KEY })
  
  console.log('Calling gemini-3.1-flash-lite...')
  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: 'Say hello in one sentence.',
  })
  
  console.log('SUCCESS! Response:', response.text)
} catch (error) {
  console.error('ERROR:', error.message)
  if (error.status) console.error('HTTP Status:', error.status)
}
