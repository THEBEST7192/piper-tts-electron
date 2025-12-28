import './index.css';
import * as tts from '@mintplex-labs/piper-tts-web';

const textInput = document.getElementById('text-input');
const voiceSelect = document.getElementById('voice-select');
const generateBtn = document.getElementById('generate-btn');
const stopBtn = document.getElementById('stop-btn');
const statusDiv = document.getElementById('status');
const audioPlayer = document.getElementById('audio-player');
const streamToggle = document.getElementById('stream-toggle');

let isGenerating = false;
let shouldStop = false;

generateBtn.addEventListener('click', async () => {
    const text = textInput.value.trim();
    if (!text) {
        statusDiv.textContent = 'Please enter some text.';
        return;
    }

    const voiceId = voiceSelect.value;
    
    isGenerating = true;
    shouldStop = false;
    generateBtn.disabled = true;
    stopBtn.disabled = false;
    statusDiv.textContent = 'Initializing Piper TTS...';

    try {
        console.log(`Generating speech with Piper for voice: ${voiceId}`);
        
        // Workaround for Piper TTS singleton bug
        if (tts.TtsSession && tts.TtsSession._instance && tts.TtsSession._instance.voiceId !== voiceId) {
            console.log(`Voice changed from ${tts.TtsSession._instance.voiceId} to ${voiceId}. Resetting session.`);
            tts.TtsSession._instance = null;
        }

        if (streamToggle.checked) {
            // Split text into sentences
            const sentences = text.split(/(?<=[.!?])\s+/).filter(s => s.trim().length > 0);
            console.log(`Streaming mode: ${sentences.length} sentences detected.`);

            for (let i = 0; i < sentences.length; i++) {
                if (shouldStop) break;
                
                statusDiv.textContent = `Generating sentence ${i + 1} of ${sentences.length}...`;
                
                const wavBlob = await tts.predict({
                    text: sentences[i],
                    voiceId: voiceId,
                }, (progress) => {
                    if (progress.total) {
                        const percent = Math.round((progress.loaded / progress.total) * 100);
                        statusDiv.textContent = `Downloading model: ${percent}%`;
                    }
                });

                if (shouldStop) break;

                console.log(`Playing sentence ${i + 1}/${sentences.length}`);
                const url = URL.createObjectURL(wavBlob);
                audioPlayer.src = url;
                
                await new Promise((resolve) => {
                    const stopHandler = () => {
                        shouldStop = true;
                        audioPlayer.pause();
                        finish();
                    };

                    const finish = () => {
                        audioPlayer.onended = null;
                        audioPlayer.onerror = null;
                        stopBtn.removeEventListener('click', stopHandler);
                        URL.revokeObjectURL(url);
                        resolve();
                    };

                    audioPlayer.onended = finish;
                    audioPlayer.onerror = (e) => {
                        console.error('Audio playback error:', e);
                        finish();
                    };

                    stopBtn.addEventListener('click', stopHandler, { once: true });
                    
                    audioPlayer.play().catch(err => {
                        console.error('Playback failed:', err);
                        finish();
                    });
                });
                
                statusDiv.textContent = `Sentence ${i + 1} finished.`;
            }
            
            if (shouldStop) {
                statusDiv.textContent = 'Streaming stopped.';
            } else {
                statusDiv.textContent = 'Streaming finished successfully!';
            }
        } else {
            // Non-streaming mode (original logic)
            const wavBlob = await tts.predict({
                text: text,
                voiceId: voiceId,
            }, (progress) => {
                if (progress.total) {
                    const percent = Math.round((progress.loaded / progress.total) * 100);
                    statusDiv.textContent = `Downloading model: ${percent}%`;
                } else {
                    statusDiv.textContent = 'Generating speech...';
                }
            });

            if (shouldStop) return;

            console.log('Speech generated, playing audio...');
            const url = URL.createObjectURL(wavBlob);
            audioPlayer.src = url;
            
            statusDiv.textContent = 'Speech generated successfully!';
            
            await new Promise((resolve) => {
                const stopHandler = () => {
                    shouldStop = true;
                    audioPlayer.pause();
                    finish();
                };

                const finish = () => {
                    audioPlayer.onended = null;
                    audioPlayer.onerror = null;
                    stopBtn.removeEventListener('click', stopHandler);
                    URL.revokeObjectURL(url);
                    statusDiv.textContent = 'Playback finished.';
                    resolve();
                };

                audioPlayer.onended = finish;
                audioPlayer.onerror = finish;

                stopBtn.addEventListener('click', stopHandler, { once: true });
                audioPlayer.play().catch(finish);
            });
        }

    } catch (error) {
        console.error('Piper generation failed:', error);
        statusDiv.textContent = 'Error: ' + error.message;
    } finally {
        isGenerating = false;
        generateBtn.disabled = false;
        stopBtn.disabled = true;
    }
});

stopBtn.addEventListener('click', () => {
    shouldStop = true;
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
    statusDiv.textContent = 'Stopping...';
});

// Initial status
statusDiv.textContent = 'Piper TTS Ready';
generateBtn.disabled = false;

// Populate voices dynamically
async function populateVoices() {
    try {
        const voices = await tts.voices();
        console.log('Available Piper voices:', voices);
        
        // Group voices by language
        const languages = {};
        voices.forEach(voice => {
            const lang = voice.language.name_english;
            if (!languages[lang]) {
                languages[lang] = [];
            }
            languages[lang].push(voice);
        });

        // Clear existing options
        voiceSelect.innerHTML = '';

        // Add options grouped by language
        Object.keys(languages).sort().forEach(lang => {
            const optgroup = document.createElement('optgroup');
            optgroup.label = lang;
            
            languages[lang].sort((a, b) => a.name.localeCompare(b.name)).forEach(voice => {
                const option = document.createElement('option');
                option.value = voice.key;
                option.textContent = `${voice.name} (${voice.quality})`;
                optgroup.appendChild(option);
            });
            
            voiceSelect.appendChild(optgroup);
        });

        // Set a default voice if available
        if (voiceSelect.options.length > 0) {
            // Prefer an English voice as default if it exists
            const enVoice = Array.from(voiceSelect.options).find(opt => opt.value.startsWith('en_US'));
            if (enVoice) {
                voiceSelect.value = enVoice.value;
            } else {
                voiceSelect.selectedIndex = 0;
            }
        }

    } catch (err) {
        console.error('Failed to fetch voices:', err);
        statusDiv.textContent = 'Error loading voices: ' + err.message;
    }
}

populateVoices();
