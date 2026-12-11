import type { VercelRequest, VercelResponse } from '@vercel/node';
import { GoogleGenAI } from '@google/genai';
import { getSupabaseAdmin } from '../../lib/supabase-admin.js';
import { applySafeCors } from '../../lib/cors.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  applySafeCors(req, res, 'POST,OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  let body: any = req.body || {};
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      body = {};
    }
  }

  // Require valid Supabase authentication token
  const authHeader = req.headers?.authorization || req.headers?.Authorization || '';
  const token = (typeof authHeader === 'string' && authHeader.startsWith('Bearer '))
    ? authHeader.slice(7).trim()
    : (body.auth_token ? String(body.auth_token).trim() : '');

  if (!token) {
    return res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
  }

  try {
    const supabaseAdmin = getSupabaseAdmin();
    const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(token);
    if (authError || !user) {
      return res.status(401).json({ error: 'Unauthorized: Invalid or expired authentication token' });
    }

    const { title, date, agendas, agenda, description, notes, lang } = body;
    const agendaText = Array.isArray(agendas) ? agendas.join(', ') : String(agenda || '').trim();
    const notesText = String(description || notes || '').trim();
    const cleanTitle = String(title || '').trim();

    if (!cleanTitle && !agendaText && !notesText) {
      return res.status(400).json({ error: 'Meeting title, agenda, or notes are required' });
    }

    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
    });

    const prompt = `
      You are an expert secretary for an organization / committee.
      Generate detailed, professional meeting minutes based on the following details:

      Meeting Title: ${cleanTitle}
      Date: ${String(date || '').trim()}
      Agendas: ${agendaText}
      Notes / Description: ${notesText}
      Language: ${lang === 'en' ? 'English' : 'Bengali'}

      Please format the output clearly with structured sections:
      1. Meeting Details & Intro
      2. Key Discussions / Highlights
      3. Decisions Made
      4. Action Items
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
    });

    return res.status(200).json({ minutes: response.text });
  } catch (error: any) {
    console.error('Gemini API Error:', error);
    return res.status(500).json({ error: error.message || 'Failed to generate meeting minutes' });
  }
}
