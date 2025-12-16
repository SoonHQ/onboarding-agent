import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import OpenAI from 'openai';
import dotenv from 'dotenv';
import { analyzeChallenge } from '../server/lib/sdb_core.js';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
});

async function runEvals() {
    console.log('🚀 Starting SDB Framework Evaluations...\n');

    const datasetPath = path.join(__dirname, 'sdb_dataset.json');
    const dataset = JSON.parse(await fs.readFile(datasetPath, 'utf-8'));

    let correctClassifications = 0;
    let correctSignals = 0;
    let validQuestions = 0;
    const total = dataset.length;

    console.log(`Loaded ${total} examples from golden dataset.\n`);

    for (const example of dataset) {
        console.log(`Processing ID ${example.id}: "${example.challenge}"`);

        const result = await analyzeChallenge(example.challenge, {}, openai);

        if (result.error) {
            console.error(`❌ Error processing ID ${example.id}: ${result.message}`);
            continue;
        }

        // Check Classification
        const isClassCorrect = result.problem_classification === example.expected_classification;
        if (isClassCorrect) correctClassifications++;
        else console.log(`   ⚠️ Classification Mismatch: Expected ${example.expected_classification}, Got ${result.problem_classification}`);

        // Check Signal
        // Note: Signal prediction can be subjective, so we check if it matches expected OR if it's a valid starting signal
        const isSignalCorrect = result.missing_signal === example.expected_missing_signal;
        if (isSignalCorrect) correctSignals++;
        else console.log(`   ⚠️ Signal Mismatch: Expected ${example.expected_missing_signal}, Got ${result.missing_signal}`);

        // Check Question Quality
        const wordCount = result.question.split(' ').length;
        const isQuestionValid = wordCount <= 40;
        if (isQuestionValid) validQuestions++;
        else console.log(`   ⚠️ Question too long: ${wordCount} words ("${result.question}")`);

        console.log(`   ✅ Prediction: ${result.problem_classification} | Signal: ${result.missing_signal}`);
    }

    console.log('\n📊 Evaluation Results:');
    console.log('------------------------------------------------');
    console.log(`Classification Accuracy: ${((correctClassifications / total) * 100).toFixed(1)}% (${correctClassifications}/${total})`);
    console.log(`Signal Accuracy:         ${((correctSignals / total) * 100).toFixed(1)}% (${correctSignals}/${total})`);
    console.log(`Question Validity:       ${((validQuestions / total) * 100).toFixed(1)}% (${validQuestions}/${total})`);
    console.log('------------------------------------------------');

    if (correctClassifications === total && correctSignals === total && validQuestions === total) {
        console.log('🎉 PERFECT SCORE!');
    } else {
        console.log('💪 Room for improvement.');
    }
}

runEvals().catch(console.error);
