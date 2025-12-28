import './index.css';
import * as tts from '@mintplex-labs/piper-tts-web';

const textInput = document.getElementById('text-input');
const voiceSelect = document.getElementById('voice-select');
const generateBtn = document.getElementById('generate-btn');
const stopBtn = document.getElementById('stop-btn');
const statusDiv = document.getElementById('status');
const audioPlayer = document.getElementById('audio-player');

let isGenerating = false;

generateBtn.addEventListener('click', async () => {
    const text = textInput.value.trim();
    if (!text) {
        statusDiv.textContent = 'Please enter some text.';
        return;
    }

    const voiceId = voiceSelect.value;
    
    isGenerating = true;
    generateBtn.disabled = true;
    stopBtn.disabled = false;
    statusDiv.textContent = 'Initializing Piper TTS...';

    try {
        console.log(`Generating speech with Piper for voice: ${voiceId}`);
        
        // Workaround for Piper TTS singleton bug: 
        // If the voiceId changes, the library reuses the old session without updating the model.
        // We force a new session by clearing the internal singleton instance if it exists.
        if (tts.TtsSession && tts.TtsSession._instance && tts.TtsSession._instance.voiceId !== voiceId) {
            console.log(`Voice changed from ${tts.TtsSession._instance.voiceId} to ${voiceId}. Resetting session.`);
            tts.TtsSession._instance = null;
        }
        
        // Show progress if downloading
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

        console.log('Speech generated, playing audio...');
        const url = URL.createObjectURL(wavBlob);
        audioPlayer.src = url;
        audioPlayer.play();
        
        statusDiv.textContent = 'Speech generated successfully!';
        
        audioPlayer.onended = () => {
            URL.revokeObjectURL(url);
            statusDiv.textContent = 'Playback finished.';
            stopBtn.disabled = true;
        };

    } catch (error) {
        console.error('Piper generation failed:', error);
        statusDiv.textContent = 'Error: ' + error.message;
    } finally {
        isGenerating = false;
        generateBtn.disabled = false;
        if (audioPlayer.paused) {
            stopBtn.disabled = true;
        }
    }
});

stopBtn.addEventListener('click', () => {
    audioPlayer.pause();
    audioPlayer.currentTime = 0;
    statusDiv.textContent = 'Stopped.';
    stopBtn.disabled = true;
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
