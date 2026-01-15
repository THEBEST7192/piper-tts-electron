import './index.css';
import * as tts from '@mintplex-labs/piper-tts-web';

const textInput = document.getElementById('text-input');
const voiceSelect = document.getElementById('voice-select');
const generateBtn = document.getElementById('generate-btn');
const stopBtn = document.getElementById('stop-btn');
const statusDiv = document.getElementById('status');
const audioPlayer = document.getElementById('audio-player');
const streamToggle = document.getElementById('stream-toggle');
const modelMgmtBtn = document.getElementById('model-mgmt-btn');
const flushBtn = document.getElementById('flush-btn');

let isGenerating = false;
let shouldStop = false;
let storedVoicesSet = new Set();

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
                // Refresh voices list to update download status indicators
                populateVoices();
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
            // Refresh voices list to update download status indicators
            populateVoices();
            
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
        const currentSelection = voiceSelect.value;
        const [voices, storedVoices] = await Promise.all([
            tts.voices(),
            tts.stored()
        ]);
        console.log('Available Piper voices:', voices);
        console.log('Stored (downloaded) voices:', storedVoices);
        
        storedVoicesSet = new Set(storedVoices);
        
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
                const isDownloaded = storedVoicesSet.has(voice.key);
                const option = document.createElement('option');
                option.value = voice.key;
                
                const statusIndicator = isDownloaded ? '✓ ' : '○ ';
                option.textContent = `${statusIndicator}${voice.name} (${voice.quality})`;
                
                if (isDownloaded) {
                    option.dataset.downloaded = 'true';
                }
                
                optgroup.appendChild(option);
            });
            
            voiceSelect.appendChild(optgroup);
        });

        // Restore previous selection if it still exists
        const optionExists = Array.from(voiceSelect.options).some(opt => opt.value === currentSelection);
        if (currentSelection && optionExists) {
            voiceSelect.value = currentSelection;
        } else if (voiceSelect.options.length > 0) {
            // Set a default voice if available
            // Prefer an English voice as default if it exists
            const enVoice = Array.from(voiceSelect.options).find(opt => opt.value.startsWith('en_US'));
            if (enVoice) {
                voiceSelect.value = enVoice.value;
            } else {
                voiceSelect.selectedIndex = 0;
            }
        }
        updateButtonStates();

    } catch (err) {
        console.error('Failed to fetch voices:', err);
        statusDiv.textContent = 'Error loading voices: ' + err.message;
    }
}

function updateButtonStates() {
    const voiceId = voiceSelect.value;
    const isDownloaded = storedVoicesSet.has(voiceId);
    
    if (isDownloaded) {
        generateBtn.textContent = 'Generate Speech';
        modelMgmtBtn.textContent = '🗑️';
        modelMgmtBtn.title = 'Delete Model';
    } else {
        generateBtn.textContent = 'Download & Generate';
        modelMgmtBtn.textContent = '💾';
        modelMgmtBtn.title = 'Download Model';
    }
}

voiceSelect.addEventListener('change', updateButtonStates);

modelMgmtBtn.addEventListener('click', async () => {
    const voiceId = voiceSelect.value;
    if (!voiceId) return;
    
    const isDownloaded = storedVoicesSet.has(voiceId);
    
    if (isDownloaded) {
        // Delete Logic
        if (!confirm(`Are you sure you want to delete the model for ${voiceId}?`)) return;
        
        try {
            await tts.remove(voiceId);
            statusDiv.textContent = 'Model deleted.';
            await populateVoices();
        } catch (error) {
            console.error('Delete failed:', error);
            statusDiv.textContent = 'Delete failed: ' + error.message;
        }
    } else {
        // Download Logic
        modelMgmtBtn.disabled = true;
        generateBtn.disabled = true;
        statusDiv.textContent = `Downloading model: ${voiceId}...`;
        
        try {
            await tts.download(voiceId, (progress) => {
                if (progress.total) {
                    const percent = Math.round((progress.loaded / progress.total) * 100);
                    statusDiv.textContent = `Downloading model: ${percent}%`;
                }
            });
            statusDiv.textContent = 'Model downloaded successfully!';
            await populateVoices();
        } catch (error) {
            console.error('Download failed:', error);
            statusDiv.textContent = 'Download failed: ' + error.message;
        } finally {
            generateBtn.disabled = false;
            updateButtonStates();
        }
    }
});

flushBtn.addEventListener('click', async () => {
    if (!confirm('Are you sure you want to delete ALL downloaded models? This cannot be undone.')) return;
    
    try {
        await tts.flush();
        statusDiv.textContent = 'All models cleared.';
        await populateVoices();
    } catch (error) {
        console.error('Flush failed:', error);
        statusDiv.textContent = 'Flush failed: ' + error.message;
    }
});

populateVoices();
