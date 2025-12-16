import express from 'express';
import OpenAI from 'openai';

const router = express.Router();

// Initialize OpenAI
// Initialize OpenAI
const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

import { analyzeChallenge, generateNextQuestion } from '../lib/sdb_core.js';

// POST /api/onboarding/analyze-challenge
router.post('/analyze-challenge', async (req, res) => {
    try {
        const { challenge, enrichedContext } = req.body;
        const result = await analyzeChallenge(challenge, enrichedContext, openai);

        if (result.error) {
            return res.status(result.message === 'Internal server error' ? 500 : 400).json(result);
        }

        res.json(result);
    } catch (error) {
        console.error('Error in analyze-challenge route:', error);
        res.status(500).json({ error: true, message: 'Internal server error' });
    }
});

// POST /api/onboarding/next-question
router.post('/next-question', async (req, res) => {
    try {
        const { challenge, history, enrichedContext, problem_classification } = req.body;
        const result = await generateNextQuestion(challenge, history, enrichedContext, problem_classification, openai);

        if (result.error) {
            return res.status(result.message === 'Internal server error' ? 500 : 400).json(result);
        }

        res.json(result);
    } catch (error) {
        console.error('Error in next-question route:', error);
        res.status(500).json({ error: true, message: 'Internal server error' });
    }
});

// POST /api/onboarding/enrich
router.post('/enrich', async (req, res) => {
    const { email } = req.body;

    if (!email || !email.includes('@')) {
        return res.json({ found: false });
    }

    const domain = email.split('@')[1];
    const apiKey = process.env.APOLLO_API_KEY;

    if (!apiKey) {
        console.warn('No Apollo API Key found');
        return res.json({ found: false });
    }

    try {
        // 1. Try to find the person first to get department/title
        const personResponse = await fetch(`https://api.apollo.io/v1/people/match?email=${email}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-cache',
                'X-Api-Key': apiKey
            }
        });

        const personData = await personResponse.json();
        console.log('Apollo Person Data:', JSON.stringify(personData, null, 2));

        let user_role = 'Manager'; // Default
        let department = '';

        if (personData.person) {
            if (personData.person.title) {
                user_role = personData.person.title;
            }

            let rawDept = personData.person.departments?.[0] || personData.person.functions?.[0] || '';
            if (rawDept) {
                department = rawDept
                    .split('_')
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                    .join(' ');
            }
        }

        // 2. Enrich Organization (using domain)
        const orgResponse = await fetch(`https://api.apollo.io/v1/organizations/enrich?domain=${domain}`, {
            method: 'GET',
            headers: {
                'Content-Type': 'application/json',
                'Cache-Control': 'no-cache',
                'X-Api-Key': apiKey
            }
        });

        const orgData = await orgResponse.json();

        if (orgData.organization) {
            res.json({
                found: true,
                company: {
                    name: orgData.organization.name,
                    industry: orgData.organization.industry || "Technology",
                    size: orgData.organization.estimated_num_employees || 100,
                    tech_stack: orgData.organization.technology_names || ["Slack", "Google Workspace"],
                    user_role: user_role,
                    logo_url: orgData.organization.logo_url || `https://logo.clearbit.com/${domain}`,
                    website_url: orgData.organization.website_url,
                    department: department
                }
            });
        } else {
            // Fallback to mock if org not found but we want to proceed for the prototype
            res.json(mockData);
        }

    } catch (error) {
        console.error('Apollo API Error:', error);
        res.status(500).json({ found: false, error: error.message });
    }
});

export default router;
