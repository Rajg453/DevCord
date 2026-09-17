import { HfInference } from '@huggingface/inference';

// We initialize the Hugging Face Inference client.
// It will automatically use the HUGGINGFACE_API_KEY from our .env file.
// If the key is missing, it will throw an error, which is good for debugging.
const hf = new HfInference(process.env.HUGGINGFACE_API_KEY);

/**
 * This function sends a message to a free open-source model on Hugging Face
 * and gets a response back. We use it for our 'DevBot'.
 * 
 * @param userMessage The message the user typed in the chat
 * @returns The AI's response text
 */
export async function askDevBot(userMessage: string): Promise<string> {
    try {
        // We define a system prompt to tell the AI how it should behave.
        // We want it to act like a helpful senior developer.
        const systemPrompt = "You are DevBot, a helpful senior software developer assistant in a chat room. Provide concise, helpful, and beginner-friendly answers to coding questions.";
        
        // We use the textGeneration method. 
        // We'll use a popular, powerful free model like Mistral.
        const response = await hf.textGeneration({
            model: 'mistralai/Mixtral-8x7B-Instruct-v0.1', // A very powerful open-source model
            inputs: `<s>[INST] ${systemPrompt}\n\nUser: ${userMessage} [/INST]`,
            parameters: {
                max_new_tokens: 250, // Limit the response length so it doesn't take forever
                temperature: 0.7, // A bit of creativity, but mostly focused
                return_full_text: false, // We only want the AI's answer, not the prompt we sent
            }
        });

        // The response comes back as an object. We return the generated text.
        return response.generated_text.trim();
    } catch (error) {
        console.error("Error asking DevBot:", error);
        return "I'm sorry, I'm having trouble connecting to my AI brain right now. Please make sure the Hugging Face API key is set!";
    }
}
