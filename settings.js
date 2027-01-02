document.addEventListener('DOMContentLoaded', () => {
    // ----------------------------------------
    // TAB SWITCHING
    // ----------------------------------------
    const navButtons = document.querySelectorAll('.nav-btn');
    const tabContents = document.querySelectorAll('.tab-content');

    navButtons.forEach(button => {
        button.addEventListener('click', () => {
            navButtons.forEach(btn => btn.classList.remove('active'));
            tabContents.forEach(tab => tab.classList.remove('active'));

            button.classList.add('active');
            const targetId = button.getAttribute('data-target');
            document.getElementById(targetId).classList.add('active');
            if (targetId === 'advanced' && typeof updateDotParticlesBeatControlsVisibility === 'function') {
                updateDotParticlesBeatControlsVisibility();
            }
        });
    });

    // ----------------------------------------
    // THEME SCHEMA & DYNAMIC UI GENERATION
    // ----------------------------------------
    const THEMES_SCHEMA = {
        ambientWave: {
            tone: { label: "Tone", options: ["blue", "purple", "warm", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["top", "bottom", "both"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] },
            opacity: { label: "Opacity", options: ["subtle", "medium", "high", "custom"] }
        },
        reactiveBorder: {
            colorStyle: { label: "Color Style", options: ["rainbow", "neonBlue", "neonPurple", "warmGlow", "custom"] },
            intensity: { label: "Intensity", options: ["low", "medium", "high", "custom"] },
            borderThickness: { label: "Border Thickness", options: ["thin", "medium", "thick", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        flowBorder: {
            colorStyle: { label: "Color Style", options: ["rainbow", "cool", "warm", "custom"] },
            direction: { label: "Direction", options: ["clockwise", "anticlockwise"] },
            speedMode: { label: "Speed Mode", options: ["calm", "balanced", "energetic", "custom"] },
            segmentLength: { label: "Segment Length", options: ["short", "medium", "long", "custom"] },
            borderThickness: { label: "Border Width", options: ["thin", "medium", "thick", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        sideBars: {
            colorStyle: { label: "Color Style", options: ["white", "yellow", "aqua", "multicolor", "custom"] },
            barThickness: { label: "Bar Thickness", options: ["thin", "medium", "thick", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            barDensity: { label: "Bar Density", options: ["low", "medium", "high", "custom"] }
        },
        flatRipples: {
            mode: { label: "Mode", options: ["sideRipples", "flatRipples"] },
            intensity: { label: "Intensity", options: ["low", "medium", "high", "custom"] },
            colorStyle: { label: "Color Style", options: ["red", "blue", "white", "multicolor", "custom"] },
            speed: { label: "Speed", options: ["calm", "balanced", "energetic", "custom"] }
        },
        dotParticles: {
            density: { label: "Density", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            directionBehavior: { label: "Direction Behavior", options: ["mostlyClockwise", "mostlyAnticlockwise", "beatReactive"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        rippleFlow: {
            mode: { label: "Mode", options: ["sideRipples", "flatRipples"] },
            intensity: { label: "Intensity", options: ["low", "medium", "high", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            colorStyle: { label: "Color Style", options: ["red", "blue", "white", "custom"] }
        },
        snowBubbleParticles: {
            fallArea: { label: "Fall Area", options: ["middle", "fullWidth"] },
            density: { label: "Density", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] },
            particleSize: { label: "Particle Size", options: ["small", "medium", "large", "custom"] }
        },
        edgeCrystals: {
            colorStyle: { label: "Color Style", options: ["blue", "purple", "red", "white", "custom"] },
            flutterStyle: { label: "Flutter Style", options: ["soft", "balanced", "energetic", "custom"] },
            density: { label: "Density", options: ["low", "medium", "high", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["left", "right", "both"] }
        },
        sideBraids: {
            colorStyle: { label: "Color Style", options: ["cyanPink", "bluePurple", "redBlue", "white", "custom"] },
            braidDensity: { label: "Braid Density", options: ["sparse", "medium", "dense", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] },
            braidWidth: { label: "Braid Width", options: ["thin", "medium", "thick", "custom"] },
            flowDirection: { label: "Flow Direction", options: ["topDown", "bottomUp"] }
        },
        crimsonDusk: {
            barMode: { label: "Bar Mode", options: ["bottom", "bottomCompact", "side", "both"] },
            barThickness: { label: "Bar Thickness", options: ["thin", "medium", "thick", "custom"] },
            barCount: { label: "Bar Count", options: ["sparse", "medium", "dense"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            filmGrain: { label: "Film Grain", options: ["off", "on"] }
        },
        auroraDrift: {
            auroraStyle: { label: "Aurora Style", options: ["ambient", "cinematic", "energetic"] },
            intensity: { label: "Intensity", options: ["subtle", "balanced", "vivid"] },
            height: { label: "Height", options: ["low", "medium", "tall"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong"] },
            motionSpeed: { label: "Motion Speed", options: ["calm", "balanced", "fast"] },
            colorPalette: { label: "Color Palette", options: ["cyanViolet", "emeraldSky", "sunsetDream", "frozenBlue", "monochrome"] },
            audioReactivity: { label: "Audio Reactivity", options: ["subtle", "balanced", "responsive"] },
            softness: { label: "Softness", options: ["misty", "smooth", "defined"] },
            layerDensity: { label: "Layer Density", options: ["light", "balanced", "rich"] }
        },
        synthwaveHorizon: {
            colorStyle: { label: "Color Style", options: ["outrun", "sunset", "neonPink", "electricCyan", "custom"] },
            speed: { label: "Speed", options: ["calm", "balanced", "energetic", "custom"] },
            horizonHeight: { label: "Horizon Height", options: ["low", "medium", "tall"] },
            sunPulse: { label: "Sun Pulse", options: ["on", "off"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        polaris: {
            colorStyle: { label: "Color Temperature", options: ["polar", "glacial", "twilight", "custom"] },
            intensity: { label: "Ambient Intensity", options: ["low", "medium", "high", "custom"] },
            density: { label: "Mist Density", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Movement Speed", options: ["calm", "balanced", "energetic", "custom"] },
            frostParticles: { label: "Frost Particles", options: ["off", "subtle", "medium", "rich"] }
        },
        frostbite: {
            colorStyle: { label: "Ice Tint", options: ["glacier", "silver", "midnight", "custom"] },
            density: { label: "Frost Density", options: ["low", "medium", "high", "custom"] },
            expansion: { label: "Expansion Intensity", options: ["subtle", "balanced", "bold"] },
            reach: { label: "Maximum Inward Reach", options: ["subtle", "medium", "deep"] },
            glowStrength: { label: "Ice Glow", options: ["soft", "medium", "strong", "custom"] },
            sensitivity: { label: "Audio Sensitivity", options: ["low", "medium", "high", "custom"] }
        },
        eventHorizon: {
            colorStyle: { label: "Color Style", options: ["gargantua", "singularity", "crimsonNova", "monolith", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["bottom", "top", "both"] },
            horizonScale: { label: "Horizon Scale", options: ["subtle", "medium", "grand"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        liquidChrome: {
            colorStyle: { label: "Color Style", options: ["iridescent", "mercury", "obsidianChrome", "roseTitanium", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["bottom", "top", "both", "sides"] },
            borderThickness: { label: "Border Thickness", options: ["thin", "medium", "thick", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] },
            bodyOpacity: { label: "Body Opacity", options: ["clear", "soft", "medium", "solid", "custom"] }
        },
        bioluminescence: {
            colorStyle: { label: "Color Style", options: ["abyssal", "seafoam", "coralViolet", "moonJelly", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["bottom", "top", "both", "sides"] },
            density: { label: "Veil Density", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        patronusMist: {
            colorStyle: { label: "Color Style", options: ["silver", "iceBlue", "moonlight", "twilight", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["bottom", "top", "both", "sides"] },
            density: { label: "Mist Density", options: ["low", "medium", "high", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        },
        bloodlines: {
            colorStyle: { label: "Color Style", options: ["bloodline", "winterBlood", "wildfire", "obsidianGold", "custom"] },
            edgeMode: { label: "Edge Mode", options: ["bottom", "sides", "perimeter"] },
            density: { label: "Channel Density", options: ["low", "medium", "high", "custom"] },
            motionStyle: { label: "Motion Style", options: ["calm", "balanced", "energetic", "custom"] },
            sensitivity: { label: "Sensitivity", options: ["low", "medium", "high", "custom"] },
            glowStrength: { label: "Glow Strength", options: ["soft", "medium", "strong", "custom"] }
        }
    };

    let cachedSettings = {};

    const themeCustomHint = document.getElementById('theme-custom-hint');
    if (themeCustomHint) {
        themeCustomHint.addEventListener('click', () => {
            const advancedNavBtn = document.querySelector('.nav-btn[data-target="advanced"]');
            if (advancedNavBtn) {
                advancedNavBtn.click();
            }
        });
    }

    function updateThemeCustomHintVisibility() {
        const customHint = document.getElementById('theme-custom-hint');
        if (!customHint) return;
        const dropdowns = document.querySelectorAll('#dynamic-theme-settings .theme-trigger');
        const hasSelectedCustom = Array.from(dropdowns).some(dd => dd.value === 'custom');
        customHint.style.display = hasSelectedCustom ? 'inline-flex' : 'none';
    }

    function renderThemeSettings(themeId) {
        const container = document.getElementById('dynamic-theme-settings');
        container.innerHTML = '';
        const schema = THEMES_SCHEMA[themeId];
        if (!schema) {
            updateThemeCustomHintVisibility();
            return;
        }
        
        const currentThemeObj = cachedSettings[themeId] || {};

        for (const [key, prop] of Object.entries(schema)) {
            const div = document.createElement('div');
            div.className = 'input-group';
            div.style.marginBottom = '16px';
            
            const label = document.createElement('label');
            label.textContent = prop.label;
            div.appendChild(label);
            
            const select = document.createElement('select');
            select.className = 'styled-select theme-trigger';
            select.dataset.key = key;
            
            for (const opt of prop.options) {
                const option = document.createElement('option');
                option.value = opt;
                // capitalize first letter and format camelCase
                let humanStr = opt.replace(/([A-Z])/g, ' $1');
                humanStr = humanStr.charAt(0).toUpperCase() + humanStr.slice(1);
                option.textContent = humanStr;
                select.appendChild(option);
            }
            
            if (currentThemeObj[key]) {
                select.value = currentThemeObj[key];
            }
            
            select.addEventListener('change', dispatchThemeUpdate);
            
            div.appendChild(select);
            container.appendChild(div);
        }

        updateThemeCustomHintVisibility();
        
        updateAdvancedSliders(themeId);
        if (typeof toggleAdvancedControls === 'function') {
            toggleAdvancedControls(themeId);
        }
    }

    function updateAdvancedSliders(theme) {
        const customThickness = document.getElementById('container-customThickness');
        const customGap = document.getElementById('container-customGap');
        const customSensitivity = document.getElementById('container-customSensitivity');
        const customSpeed = document.getElementById('container-customSpeed');
        const customGlow = document.getElementById('container-customGlow');
        const customBody = document.getElementById('container-customBodyOpacity');
        const customOpacity = document.getElementById('container-customOpacity');
        
        const schema = THEMES_SCHEMA[theme];
        let showThick = false, showGap = false, showSens = false, showSpeed = false, showGlow = false;
        
        if (schema) {
            if ('barThickness' in schema || 'borderThickness' in schema || 'particleSize' in schema || 'braidWidth' in schema || theme === 'synthwaveHorizon') {
                showThick = true;
                document.getElementById('label-customThickness').textContent = 
                    theme === 'flowBorder' ? "Border Width" :
                    'barThickness' in schema ? "Bar Thickness" :
                    'borderThickness' in schema ? "Border Thickness" :
                    'braidWidth' in schema ? "Braid Thickness" :
                    theme === 'synthwaveHorizon' ? "Line Thickness" : "Particle Size";
            }
            
            // Flow Border's custom segment length uses the gap slider (customGap) so it
            // never shares a value with the Border Width slider (customThickness).
            if ('barDensity' in schema || 'density' in schema || 'braidDensity' in schema || 'segmentLength' in schema) {
                showGap = true;
                document.getElementById('label-customGap').textContent = 
                    'barDensity' in schema ? "Bar Gap" :
                    'braidDensity' in schema ? "Braid Density" :
                    'segmentLength' in schema ? "Segment Length" :
                    theme === 'frostbite' ? "Frost Density Gap" : "Density Gap";
            }
            
            if (theme !== 'synthwaveHorizon' && ('sensitivity' in schema || 'intensity' in schema || 'speed' in schema || 'speedMode' in schema || 'motionStyle' in schema || 'flutterStyle' in schema)) {
                showSens = true;
                document.getElementById('label-customSensitivity').textContent = 
                    theme === 'frostbite' ? "Audio Sensitivity" :
                    'sensitivity' in schema ? "Sensitivity" :
                    'intensity' in schema ? "Intensity" :
                    'flutterStyle' in schema ? "Flutter Energy" : "Speed / Motion";
            }

            if ('speed' in schema || 'speedMode' in schema || 'motionStyle' in schema || 'flutterStyle' in schema) {
                showSpeed = true;
                document.getElementById('label-customSpeed').textContent = 
                    'flutterStyle' in schema ? "Flutter Speed" : "Movement Speed";
            }

            if ('glowStrength' in schema && (theme === 'synthwaveHorizon' || (Array.isArray(schema.glowStrength?.options) && schema.glowStrength.options.includes('custom')))) {
                showGlow = true;
                const labelGlow = document.getElementById('label-customGlow');
                if (labelGlow) labelGlow.textContent = theme === 'frostbite' ? "Ice Glow" : "Glow Strength";
            }
        }
        
        customThickness.style.display = showThick ? 'block' : 'none';
        customGap.style.display = showGap ? 'block' : 'none';
        customSensitivity.style.display = showSens ? 'block' : 'none';
        customSpeed.style.display = showSpeed ? 'block' : 'none';
        if (customGlow) customGlow.style.display = showGlow ? 'block' : 'none';
        if (customBody) {
            customBody.style.display = schema && schema.bodyOpacity && Array.isArray(schema.bodyOpacity.options) && schema.bodyOpacity.options.includes('custom') ? 'block' : 'none';
        }
        if (customOpacity) {
            customOpacity.style.display = schema && schema.opacity && Array.isArray(schema.opacity.options) && schema.opacity.options.includes('custom') ? 'block' : 'none';
        }
        updateDotParticlesBeatControlsVisibility();
    }

    function updateDotParticlesBeatControlsVisibility() {
        const dotBeatControls = document.getElementById('dot-particles-beat-controls');
        if (!dotBeatControls) return;

        const currentTheme = themeSelector ? themeSelector.value : (cachedSettings?.selectedTheme || 'ambientWave');
        let directionBehavior = 'mostlyClockwise';
        if (cachedSettings?.dotParticles?.directionBehavior) {
            directionBehavior = cachedSettings.dotParticles.directionBehavior;
        }
        const dirSelect = document.querySelector('#dynamic-theme-settings select[data-key="directionBehavior"]');
        if (dirSelect) {
            directionBehavior = dirSelect.value;
        }

        const shouldShow = (currentTheme === 'dotParticles' && directionBehavior === 'beatReactive');
        dotBeatControls.style.display = shouldShow ? 'block' : 'none';
    }

    // ----------------------------------------
    // THEME AUTOMATION AGENT BINDINGS
    // ----------------------------------------
    const enableThemeAutomation = document.getElementById('enableThemeAutomation');
    const themeAutoControls = document.getElementById('themeAutoControls');
    const intervalMinutes = document.getElementById('intervalMinutes');
    const dayThemeSelect = document.getElementById('dayThemeSelect');
    const nightThemeSelect = document.getElementById('nightThemeSelect');
    const dayStartHourInput = document.getElementById('dayStartHourInput');
    const nightStartHourInput = document.getElementById('nightStartHourInput');

    function formatHour(hour) {
        if (hour === 0) return '12 AM';
        if (hour === 12) return '12 PM';
        return hour > 12 ? `${hour - 12} PM` : `${hour} AM`;
    }

    function updateThemeLabels(dayStart, nightStart) {
        const dayThemeLabel = document.getElementById('dayThemeLabel');
        const nightThemeLabel = document.getElementById('nightThemeLabel');
        if (dayThemeLabel) {
            dayThemeLabel.textContent = `Daytime Theme (${formatHour(dayStart)} - ${formatHour(nightStart)}):`;
        }
        if (nightThemeLabel) {
            nightThemeLabel.textContent = `Nighttime Theme (${formatHour(nightStart)} - ${formatHour(dayStart)}):`;
        }
    }

    let automationErrorTimeout = null;
    function showAutomationError(message) {
        const errorEl = document.getElementById('theme-automation-error');
        if (!errorEl) return;
        errorEl.textContent = message;
        errorEl.style.opacity = '1';
        if (automationErrorTimeout) clearTimeout(automationErrorTimeout);
        automationErrorTimeout = setTimeout(() => {
            errorEl.style.opacity = '0';
        }, 3000);
    }

    function toggleAutoControls(isEnabled) {
        if (themeAutoControls) {
            themeAutoControls.style.display = isEnabled ? 'block' : 'none';
        }
    }

    function updateAutomationSetting(patch) {
        if (window.visualizerSettings) {
            const currentAutomation = cachedSettings.themeAutomation || {};
            const nextAutomation = { ...currentAutomation, ...patch };
            cachedSettings.themeAutomation = nextAutomation; // Optimistic local cache update!
            window.visualizerSettings.update({
                themeAutomation: nextAutomation
            });
        }
    }

    if (enableThemeAutomation) {
        enableThemeAutomation.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            toggleAutoControls(isChecked);
            updateAutomationSetting({ enabled: isChecked });
        });
    }

    if (intervalMinutes) {
        intervalMinutes.addEventListener('change', (e) => {
            let val = parseInt(e.target.value, 10);
            if (isNaN(val)) {
                val = 30;
            }
            // Clamp to the input's declared min/max (1-120) so the UI value
            // always matches what actually gets saved and used.
            val = Math.max(1, Math.min(120, val));
            intervalMinutes.value = val;
            updateAutomationSetting({ checkIntervalMinutes: val });
        });
    }

    if (dayThemeSelect) {
        dayThemeSelect.addEventListener('change', (e) => {
            updateAutomationSetting({ dayTheme: e.target.value });
        });
    }

    if (nightThemeSelect) {
        nightThemeSelect.addEventListener('change', (e) => {
            updateAutomationSetting({ nightTheme: e.target.value });
        });
    }

    if (dayStartHourInput) {
        dayStartHourInput.addEventListener('change', (e) => {
            let val = parseInt(e.target.value, 10);
            if (isNaN(val) || val < 0 || val > 23) {
                val = 6;
                dayStartHourInput.value = val;
            }
            const nightStart = nightStartHourInput ? parseInt(nightStartHourInput.value, 10) : 18;
            if (val === nightStart) {
                showAutomationError("Day and Night hours cannot be identical.");
                val = cachedSettings.themeAutomation?.dayStartHour ?? 6;
                dayStartHourInput.value = val;
            }
            updateAutomationSetting({ dayStartHour: val });
            updateThemeLabels(val, isNaN(nightStart) ? 18 : nightStart);
        });
    }

    if (nightStartHourInput) {
        nightStartHourInput.addEventListener('change', (e) => {
            let val = parseInt(e.target.value, 10);
            if (isNaN(val) || val < 0 || val > 23) {
                val = 18;
                nightStartHourInput.value = val;
            }
            const dayStart = dayStartHourInput ? parseInt(dayStartHourInput.value, 10) : 6;
            if (val === dayStart) {
                showAutomationError("Day and Night hours cannot be identical.");
                val = cachedSettings.themeAutomation?.nightStartHour ?? 18;
                nightStartHourInput.value = val;
            }
            updateAutomationSetting({ nightStartHour: val });
            updateThemeLabels(isNaN(dayStart) ? 6 : dayStart, val);
        });
    }

    // ----------------------------------------
    // FOCUS MODE BINDINGS
    // ----------------------------------------
    const focusModeCheckbox = document.getElementById('focus-mode-checkbox');
    const focusModeSettingsContainer = document.getElementById('focus-mode-settings-container');
    const focusModeDimOpacity = document.getElementById('focus-mode-dim-opacity');
    const focusModeIdleTimeout = document.getElementById('focus-mode-idle-timeout');
    const focusModeTransitionDuration = document.getElementById('focus-mode-transition-duration');

    function toggleFocusModeControls(isEnabled) {
        if (focusModeSettingsContainer) {
            focusModeSettingsContainer.style.display = isEnabled ? 'block' : 'none';
        }
    }

    function updateFocusModeSetting(patch) {
        if (window.visualizerSettings) {
            const currentFocusMode = cachedSettings.focusMode || {};
            const nextFocusMode = { ...currentFocusMode, ...patch };
            cachedSettings.focusMode = nextFocusMode; // Optimistic local cache update
            window.visualizerSettings.update({
                focusMode: nextFocusMode
            });
        }
    }

    if (focusModeCheckbox) {
        focusModeCheckbox.addEventListener('change', (e) => {
            const isChecked = e.target.checked;
            toggleFocusModeControls(isChecked);
            updateFocusModeSetting({ enabled: isChecked });
        });
    }

    if (focusModeDimOpacity) {
        focusModeDimOpacity.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) / 100;
            const valEl = document.getElementById('val-focus-mode-dim-opacity');
            if (valEl) valEl.textContent = `${e.target.value}%`;
            updateFocusModeSetting({ dimOpacity: val });
        });
    }

    if (focusModeIdleTimeout) {
        focusModeIdleTimeout.addEventListener('input', (e) => {
            const val = parseInt(e.target.value, 10) || 5;
            const valEl = document.getElementById('val-focus-mode-idle-timeout');
            if (valEl) valEl.textContent = `${val}s`;
            updateFocusModeSetting({ idleTimeout: val });
        });
    }

    if (focusModeTransitionDuration) {
        focusModeTransitionDuration.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 1.5;
            const valEl = document.getElementById('val-focus-mode-transition-duration');
            if (valEl) valEl.textContent = `${val.toFixed(1)}s`;
            updateFocusModeSetting({ transitionDuration: val });
        });
    }

    // ----------------------------------------
    // COLOR MODULATION BINDINGS
    // ----------------------------------------
    const colorModulationMode = document.getElementById('color-modulation-mode');
    const colorModulationControls = document.getElementById('color-modulation-controls');
    const colorModulationSensitivity = document.getElementById('color-modulation-sensitivity');
    const colorModulationSpeed = document.getElementById('color-modulation-speed');

    function toggleColorModulationControls(mode) {
        if (!colorModulationControls) return;
        if (mode === 'none') {
            colorModulationControls.style.display = 'none';
        } else {
            colorModulationControls.style.display = 'block';
            
            // Show/hide sensitivity based on mode
            const sensitivityContainer = document.getElementById('container-modulation-sensitivity');
            if (sensitivityContainer) {
                sensitivityContainer.style.display = mode === 'beat' ? 'block' : 'none';
            }
        }
    }

    function updateColorModulationSetting(patch) {
        if (window.visualizerSettings) {
            const currentMod = cachedSettings.colorModulation || {};
            const nextMod = { ...currentMod, ...patch };
            cachedSettings.colorModulation = nextMod;
            window.visualizerSettings.update({
                colorModulation: nextMod
            });
        }
    }

    if (colorModulationMode) {
        colorModulationMode.addEventListener('change', (e) => {
            const mode = e.target.value;
            toggleColorModulationControls(mode);
            updateColorModulationSetting({
                enabled: mode !== 'none',
                mode: mode === 'none' ? 'amplitude' : mode
            });
        });
    }

    if (colorModulationSensitivity) {
        colorModulationSensitivity.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 1.3;
            const valEl = document.getElementById('val-color-modulation-sensitivity');
            if (valEl) valEl.textContent = val.toFixed(1);
            updateColorModulationSetting({ sensitivity: val });
        });
    }

    if (colorModulationSpeed) {
        colorModulationSpeed.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 0.10;
            const valEl = document.getElementById('val-color-modulation-speed');
            if (valEl) valEl.textContent = val.toFixed(2);
            updateColorModulationSetting({ transitionSpeed: val });
        });
    }

    // ----------------------------------------
    // DUAL THEME LAYERING BINDINGS
    // ----------------------------------------
    const toggleDualTheme = document.getElementById('toggle-dual-theme');
    const dualThemeWarning = document.getElementById('dual-theme-warning');
    const dualThemeControls = document.getElementById('dual-theme-controls');
    const secondaryThemeSelector = document.getElementById('secondary-theme-selector');
    const secondaryThemeOpacity = document.getElementById('secondary-theme-opacity');
    const btnToggleSecondaryProps = document.getElementById('btn-toggle-secondary-props');
    const secondaryAccordionArrow = document.getElementById('secondary-accordion-arrow');
    const secondaryThemePropsBody = document.getElementById('secondary-theme-props-body');

    function toggleDualThemeUI(enabled) {
        if (dualThemeWarning) dualThemeWarning.style.display = enabled ? 'flex' : 'none';
        if (dualThemeControls) dualThemeControls.style.display = enabled ? 'block' : 'none';
    }

    function updateSecondaryThemeOptions(currentPrimary) {
        if (!secondaryThemeSelector) return;
        const options = secondaryThemeSelector.options;
        for (let i = 0; i < options.length; i++) {
            const opt = options[i];
            if (opt.value === 'none') continue;
            if (opt.value === currentPrimary) {
                opt.disabled = true;
                if (!opt.text.includes('(Primary Active)')) {
                    opt.text = opt.text + ' (Primary Active)';
                }
            } else {
                opt.disabled = false;
                opt.text = opt.text.replace(' (Primary Active)', '');
            }
        }
    }

    function renderSecondaryThemeSettings(themeId) {
        const container = document.getElementById('dynamic-secondary-theme-settings');
        if (!container) return;
        container.innerHTML = '';
        if (!themeId || themeId === 'none') {
            container.innerHTML = '<p class="setting-desc" style="margin-top: 8px;">Select a secondary theme above to customize its properties.</p>';
            return;
        }
        const schema = THEMES_SCHEMA[themeId];
        if (!schema) return;
        
        const currentThemeObj = cachedSettings[themeId] || {};

        for (const [key, prop] of Object.entries(schema)) {
            const div = document.createElement('div');
            div.className = 'input-group';
            div.style.marginBottom = '14px';
            
            const label = document.createElement('label');
            label.textContent = prop.label;
            div.appendChild(label);
            
            const select = document.createElement('select');
            select.className = 'styled-select secondary-theme-trigger';
            select.dataset.key = key;
            
            for (const opt of prop.options) {
                const option = document.createElement('option');
                option.value = opt;
                let humanStr = opt.replace(/([A-Z])/g, ' $1');
                humanStr = humanStr.charAt(0).toUpperCase() + humanStr.slice(1);
                option.textContent = humanStr;
                select.appendChild(option);
            }
            
            if (currentThemeObj[key]) {
                select.value = currentThemeObj[key];
            }
            
            select.addEventListener('change', () => {
                dispatchSecondaryThemePropertiesUpdate(themeId);
            });
            
            div.appendChild(select);
            container.appendChild(div);
        }
    }

    function dispatchSecondaryThemePropertiesUpdate(themeId) {
        if (!window.visualizerSettings || !themeId || themeId === 'none') return;
        const dropdowns = document.querySelectorAll('#dynamic-secondary-theme-settings .secondary-theme-trigger');
        const themePatch = {};
        dropdowns.forEach(dd => {
            themePatch[dd.dataset.key] = dd.value;
        });

        if (!cachedSettings[themeId]) cachedSettings[themeId] = {};
        Object.assign(cachedSettings[themeId], themePatch);

        window.visualizerSettings.update({
            [themeId]: themePatch
        });
    }

    function updateDualThemeSetting(patch) {
        if (window.visualizerSettings) {
            const currentDual = cachedSettings.dualTheme || {};
            const nextDual = { ...currentDual, ...patch };
            cachedSettings.dualTheme = nextDual;
            window.visualizerSettings.update({
                dualTheme: nextDual
            });
        }
    }

    if (toggleDualTheme) {
        toggleDualTheme.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            toggleDualThemeUI(enabled);
            updateDualThemeSetting({ enabled });
        });
    }

    if (secondaryThemeSelector) {
        secondaryThemeSelector.addEventListener('change', (e) => {
            const secTheme = e.target.value;
            renderSecondaryThemeSettings(secTheme);
            updateDualThemeSetting({ secondaryTheme: secTheme });
        });
    }

    if (secondaryThemeOpacity) {
        secondaryThemeOpacity.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value) || 0.7;
            const valEl = document.getElementById('val-secondary-theme-opacity');
            if (valEl) valEl.textContent = `${Math.round(val * 100)}%`;
            updateDualThemeSetting({ opacity: val });
        });
    }

    if (btnToggleSecondaryProps) {
        btnToggleSecondaryProps.addEventListener('click', () => {
            if (!secondaryThemePropsBody) return;
            const isCurrentlyOpen = secondaryThemePropsBody.style.display === 'block';
            secondaryThemePropsBody.style.display = isCurrentlyOpen ? 'none' : 'block';
            if (secondaryAccordionArrow) {
                secondaryAccordionArrow.classList.toggle('open', !isCurrentlyOpen);
            }
        });
    }

    const themeSelector = document.getElementById('theme-selector');
    if (themeSelector) {
        themeSelector.addEventListener('change', (e) => {
            const themeId = e.target.value;
            syncThemeUI(themeId);
            updateSecondaryThemeOptions(themeId);

            if (secondaryThemeSelector && secondaryThemeSelector.value === themeId) {
                secondaryThemeSelector.value = 'none';
                renderSecondaryThemeSettings('none');
                updateDualThemeSetting({ secondaryTheme: 'none' });
            }

            // Also trigger an update to actually switch the active visualizer theme
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    selectedTheme: themeId
                });
            }
        });
    }


    const performanceModeSelector = document.getElementById('performance-mode-selector');
    if (performanceModeSelector) {
        performanceModeSelector.addEventListener('change', (e) => {
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    performanceMode: e.target.value
                });
            }
        });
    }

    const alwaysOnTopCheckbox = document.getElementById('always-on-top-checkbox');
    if (alwaysOnTopCheckbox) {
        alwaysOnTopCheckbox.addEventListener('change', (e) => {
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    alwaysOnTop: e.target.checked
                });
            }
        });
    }

    const launchCheckbox = document.getElementById('launch-on-startup-checkbox');
    if (launchCheckbox) {
        launchCheckbox.addEventListener('change', (e) => {
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    launchOnStartup: e.target.checked
                });
            }
        });
    }

    // ----------------------------------------
    // MULTI-MONITOR & DISPLAYS LOGIC
    // ----------------------------------------
    let currentDisplaysInfo = null;

    const multiMonitorTargetMode = document.getElementById('multi-monitor-target-mode');
    const multiMonitorCustomContainer = document.getElementById('multi-monitor-custom-container');
    const multiMonitorDisplaysList = document.getElementById('multi-monitor-displays-list');
    const multiMonitorMirrorCheckbox = document.getElementById('multi-monitor-mirror-checkbox');
    const multiMonitorSeamCheckbox = document.getElementById('multi-monitor-seam-checkbox');
    const multiMonitorSplitThemeCheckbox = document.getElementById('multi-monitor-split-theme-checkbox');

    // ----------------------------------------
    // DESKTOP LYRICS (BETA) BINDINGS
    // ----------------------------------------
    const desktopLyricsEnabledCheckbox = document.getElementById('desktop-lyrics-enabled-checkbox');
    const desktopLyricsControls = document.getElementById('desktop-lyrics-controls');
    const desktopLyricsStyleSelect = document.getElementById('desktop-lyrics-style-select');
    const desktopLyricsFontStyleSelect = document.getElementById('desktop-lyrics-font-style-select');
    const desktopLyricsFontPreview = document.getElementById('desktop-lyrics-font-preview');
    const desktopLyricsPositionSelect = document.getElementById('desktop-lyrics-position-select');
    const desktopLyricsColorModeSelect = document.getElementById('desktop-lyrics-color-mode-select');
    const desktopLyricsCustomColorRow = document.getElementById('desktop-lyrics-custom-color-row');
    const desktopLyricsCustomColorInput = document.getElementById('desktop-lyrics-custom-color-input');
    const desktopLyricsCustomColorLabel = document.getElementById('desktop-lyrics-custom-color-label');
    const desktopLyricsDisplayModeSelect = document.getElementById('desktop-lyrics-display-mode-select');
    const desktopLyricsFontScale = document.getElementById('desktop-lyrics-font-scale');
    const desktopLyricsOpacity = document.getElementById('desktop-lyrics-opacity');
    const desktopLyricsTimingOffset = document.getElementById('desktop-lyrics-timing-offset');
    const desktopLyricsPauseHideSelect = document.getElementById('desktop-lyrics-pause-hide-select');
    const desktopLyricsAudioReactiveCheckbox = document.getElementById('desktop-lyrics-audio-reactive-checkbox');
    const desktopLyricsTrackInfoCheckbox = document.getElementById('desktop-lyrics-track-info-checkbox');
    const lyricsShortcutBadge = document.getElementById('lyrics-shortcut-badge');
    const btnLyricsGotoHotkey = document.getElementById('btn-lyrics-goto-hotkey');
    const lyricsStatusDot = document.getElementById('lyrics-status-dot');
    const lyricsStatusTrack = document.getElementById('lyrics-status-track');
    const lyricsStatusSub = document.getElementById('lyrics-status-sub');
    const lyricsSyncPill = document.getElementById('lyrics-sync-pill');

    function formatMediaSourceName(rawSource) {
        if (!rawSource || typeof rawSource !== 'string') return '';
        let clean = rawSource.trim();
        const bangIdx = clean.indexOf('!');
        if (bangIdx !== -1) {
            clean = clean.slice(0, bangIdx);
        }
        clean = clean.replace(/\.exe$/i, '');
        if (/spotify/i.test(clean)) return 'Spotify';
        if (/applemusic/i.test(clean)) return 'Apple Music';
        if (/chrome/i.test(clean)) return 'Chrome';
        if (/msedge/i.test(clean)) return 'Edge';
        if (/firefox/i.test(clean)) return 'Firefox';
        if (/vlc/i.test(clean)) return 'VLC';
        return clean.split(/[._\\]/).pop() || clean;
    }

    let latestLyricsStatus = null;

    function renderLyricsStatusCard(st) {
        latestLyricsStatus = st;
        if (!lyricsStatusTrack || !lyricsStatusSub || !lyricsSyncPill || !lyricsStatusDot) {
            return;
        }
        if (!st || !st.enabled) {
            const shortcutLabel = (cachedSettings?.shortcuts?.toggleLyrics && cachedSettings.shortcuts.toggleLyrics !== 'None')
                ? ` or press ${cachedSettings.shortcuts.toggleLyrics}`
                : '';
            lyricsStatusDot.style.background = '#64748b';
            lyricsStatusDot.style.boxShadow = 'none';
            lyricsStatusTrack.textContent = 'Desktop Lyrics Disabled';
            lyricsStatusSub.textContent = `Enable Desktop Lyrics${shortcutLabel} to show live synced lyrics.`;
            lyricsSyncPill.textContent = 'Off';
            lyricsSyncPill.style.background = 'rgba(148, 163, 184, 0.14)';
            lyricsSyncPill.style.color = '#94a3b8';
            lyricsSyncPill.style.borderColor = 'rgba(148, 163, 184, 0.22)';
            return;
        }

        if (!st.active || !st.title) {
            lyricsStatusDot.style.background = '#f59e0b';
            lyricsStatusDot.style.boxShadow = '0 0 8px rgba(245, 158, 11, 0.45)';
            lyricsStatusTrack.textContent = 'Waiting for media playback...';
            lyricsStatusSub.textContent = 'Play a song in Spotify or any Windows media player.';
            lyricsSyncPill.textContent = 'Waiting';
            lyricsSyncPill.style.background = 'rgba(245, 158, 11, 0.14)';
            lyricsSyncPill.style.color = '#fbbf24';
            lyricsSyncPill.style.borderColor = 'rgba(245, 158, 11, 0.28)';
            return;
        }

        const isPlaying = st.status === 'playing';
        const src = formatMediaSourceName(st.sourceApp);
        lyricsStatusDot.style.background = isPlaying ? '#2ecc71' : '#f59e0b';
        lyricsStatusDot.style.boxShadow = isPlaying
            ? '0 0 8px rgba(46, 204, 113, 0.55)'
            : '0 0 8px rgba(245, 158, 11, 0.45)';
        lyricsStatusTrack.textContent = st.artist ? `${st.title} — ${st.artist}` : st.title;
        const stateLabel = isPlaying
            ? 'Playing'
            : (st.pausedAutoHidden ? 'Paused (auto-hidden on desktop)' : 'Paused');
        lyricsStatusSub.textContent = src ? `${stateLabel} via ${src}` : stateLabel;

        if (st.lyricsMode === 'synced') {
            lyricsSyncPill.textContent = st.lineCount > 0 ? `Synced LRC • ${st.lineCount}` : 'Synced LRC';
            lyricsSyncPill.style.background = 'rgba(0, 212, 255, 0.14)';
            lyricsSyncPill.style.color = '#38bdf8';
            lyricsSyncPill.style.borderColor = 'rgba(0, 212, 255, 0.32)';
        } else if (st.lyricsMode === 'plain') {
            lyricsSyncPill.textContent = 'Plain Text';
            lyricsSyncPill.style.background = 'rgba(129, 140, 248, 0.16)';
            lyricsSyncPill.style.color = '#a5b4fc';
            lyricsSyncPill.style.borderColor = 'rgba(129, 140, 248, 0.3)';
        } else if (st.lyricsMode === 'loading') {
            lyricsSyncPill.textContent = 'Searching...';
            lyricsSyncPill.style.background = 'rgba(245, 158, 11, 0.14)';
            lyricsSyncPill.style.color = '#fbbf24';
            lyricsSyncPill.style.borderColor = 'rgba(245, 158, 11, 0.28)';
        } else if (st.instrumental) {
            lyricsSyncPill.textContent = 'Instrumental';
            lyricsSyncPill.style.background = 'rgba(148, 163, 184, 0.14)';
            lyricsSyncPill.style.color = '#cbd5e1';
            lyricsSyncPill.style.borderColor = 'rgba(148, 163, 184, 0.25)';
        } else {
            lyricsSyncPill.textContent = 'No Lyrics';
            lyricsSyncPill.style.background = 'rgba(239, 68, 68, 0.14)';
            lyricsSyncPill.style.color = '#fca5a5';
            lyricsSyncPill.style.borderColor = 'rgba(239, 68, 68, 0.28)';
        }
    }

    if (btnLyricsGotoHotkey) {
        btnLyricsGotoHotkey.addEventListener('click', () => {
            const tweaksBtn = document.querySelector('.nav-btn[data-target="tweaks"]');
            if (tweaksBtn) tweaksBtn.click();
            const lyricsHotkeyInput = document.getElementById('hotkey-toggle-lyrics');
            if (lyricsHotkeyInput) {
                setTimeout(() => {
                    lyricsHotkeyInput.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    lyricsHotkeyInput.focus();
                }, 60);
            }
        });
    }

    if (window.paralineLyrics) {
        if (typeof window.paralineLyrics.getStatus === 'function') {
            window.paralineLyrics.getStatus().then((st) => {
                renderLyricsStatusCard(st);
            }).catch(() => {});
        }
        if (typeof window.paralineLyrics.onStatusUpdate === 'function') {
            window.paralineLyrics.onStatusUpdate((st) => {
                renderLyricsStatusCard(st);
            });
        }
    }

    let pendingDesktopLyricsPatch = {};
    let desktopLyricsDebounceTimer = null;

    function updateDesktopLyricsSetting(patch) {
        if (!window.visualizerSettings) return;
        const currentDl = cachedSettings.desktopLyrics || {};
        const nextDl = { ...currentDl, ...pendingDesktopLyricsPatch, ...patch };
        pendingDesktopLyricsPatch = {};
        if (desktopLyricsDebounceTimer) {
            clearTimeout(desktopLyricsDebounceTimer);
            desktopLyricsDebounceTimer = null;
        }
        cachedSettings.desktopLyrics = nextDl;
        window.visualizerSettings.update({
            desktopLyrics: nextDl
        });
    }

    function scheduleDesktopLyricsSetting(patch) {
        pendingDesktopLyricsPatch = { ...pendingDesktopLyricsPatch, ...patch };
        if (desktopLyricsDebounceTimer) {
            clearTimeout(desktopLyricsDebounceTimer);
        }
        desktopLyricsDebounceTimer = setTimeout(() => {
            desktopLyricsDebounceTimer = null;
            updateDesktopLyricsSetting({});
        }, 65);
    }

    function applyDesktopLyricsFontPreview(fontStyle) {
        if (desktopLyricsFontPreview) {
            desktopLyricsFontPreview.className = `lyrics-font-preview font-${fontStyle}`;
        }
    }

    function applyDesktopLyricsUI(dl = {}) {
        const enabled = !!dl.enabled;
        if (desktopLyricsEnabledCheckbox) {
            desktopLyricsEnabledCheckbox.checked = enabled;
        }
        if (desktopLyricsControls) {
            desktopLyricsControls.style.display = enabled ? 'block' : 'none';
        }
        if (desktopLyricsStyleSelect && dl.style) {
            desktopLyricsStyleSelect.value = dl.style;
        }
        if (desktopLyricsFontStyleSelect) {
            const fontStyle = dl.fontStyle || 'default';
            desktopLyricsFontStyleSelect.value = fontStyle;
            applyDesktopLyricsFontPreview(fontStyle);
        }
        if (desktopLyricsPositionSelect && dl.position) {
            desktopLyricsPositionSelect.value = dl.position;
        }
        if (desktopLyricsColorModeSelect && dl.colorMode) {
            desktopLyricsColorModeSelect.value = dl.colorMode;
        }
        if (desktopLyricsCustomColorRow) {
            desktopLyricsCustomColorRow.style.display = dl.colorMode === 'custom' ? 'block' : 'none';
        }
        if (desktopLyricsCustomColorInput && dl.customColor) {
            desktopLyricsCustomColorInput.value = dl.customColor;
            if (desktopLyricsCustomColorLabel) {
                desktopLyricsCustomColorLabel.textContent = dl.customColor;
            }
        }
        if (desktopLyricsDisplayModeSelect && dl.displayMode) {
            desktopLyricsDisplayModeSelect.value = dl.displayMode;
        }
        if (desktopLyricsFontScale && dl.fontScale !== undefined) {
            desktopLyricsFontScale.value = dl.fontScale;
            const el = document.getElementById('val-desktop-lyrics-font-scale');
            if (el) el.textContent = `${Math.round(dl.fontScale * 100)}%`;
        }
        if (desktopLyricsOpacity && dl.opacity !== undefined) {
            desktopLyricsOpacity.value = dl.opacity;
            const el = document.getElementById('val-desktop-lyrics-opacity');
            if (el) el.textContent = `${Math.round(dl.opacity * 100)}%`;
        }
        if (desktopLyricsTimingOffset && dl.timingOffsetMs !== undefined) {
            desktopLyricsTimingOffset.value = dl.timingOffsetMs;
            const el = document.getElementById('val-desktop-lyrics-timing-offset');
            if (el) {
                const ms = Math.round(dl.timingOffsetMs);
                el.textContent = ms > 0 ? `+${ms}ms` : `${ms}ms`;
            }
        }
        if (desktopLyricsPauseHideSelect && dl.pauseHideSeconds !== undefined) {
            desktopLyricsPauseHideSelect.value = String(dl.pauseHideSeconds);
        }
        if (desktopLyricsAudioReactiveCheckbox && dl.audioReactive !== undefined) {
            desktopLyricsAudioReactiveCheckbox.checked = !!dl.audioReactive;
        }
        if (desktopLyricsTrackInfoCheckbox && dl.showTrackInfo !== undefined) {
            desktopLyricsTrackInfoCheckbox.checked = !!dl.showTrackInfo;
        }
    }

    if (desktopLyricsEnabledCheckbox) {
        desktopLyricsEnabledCheckbox.addEventListener('change', (e) => {
            const enabled = e.target.checked;
            if (desktopLyricsControls) {
                desktopLyricsControls.style.display = enabled ? 'block' : 'none';
            }
            updateDesktopLyricsSetting({ enabled });
        });
    }
    if (desktopLyricsStyleSelect) {
        desktopLyricsStyleSelect.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ style: e.target.value });
        });
    }
    if (desktopLyricsFontStyleSelect) {
        desktopLyricsFontStyleSelect.addEventListener('change', (e) => {
            const fontStyle = e.target.value;
            applyDesktopLyricsFontPreview(fontStyle);
            updateDesktopLyricsSetting({ fontStyle });
        });
    }

    if (desktopLyricsPositionSelect) {
        desktopLyricsPositionSelect.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ position: e.target.value });
        });
    }
    if (desktopLyricsColorModeSelect) {
        desktopLyricsColorModeSelect.addEventListener('change', (e) => {
            const colorMode = e.target.value;
            if (desktopLyricsCustomColorRow) {
                desktopLyricsCustomColorRow.style.display = colorMode === 'custom' ? 'block' : 'none';
            }
            updateDesktopLyricsSetting({ colorMode });
        });
    }
    if (desktopLyricsCustomColorInput) {
        desktopLyricsCustomColorInput.addEventListener('input', (e) => {
            const customColor = e.target.value;
            if (desktopLyricsCustomColorLabel) {
                desktopLyricsCustomColorLabel.textContent = customColor;
            }
            scheduleDesktopLyricsSetting({ customColor });
        });
        desktopLyricsCustomColorInput.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ customColor: e.target.value });
        });
    }
    if (desktopLyricsDisplayModeSelect) {
        desktopLyricsDisplayModeSelect.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ displayMode: e.target.value });
        });
    }
    if (desktopLyricsFontScale) {
        desktopLyricsFontScale.addEventListener('input', (e) => {
            const fontScale = parseFloat(e.target.value) || 1.0;
            const el = document.getElementById('val-desktop-lyrics-font-scale');
            if (el) el.textContent = `${Math.round(fontScale * 100)}%`;
            scheduleDesktopLyricsSetting({ fontScale });
        });
        desktopLyricsFontScale.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ fontScale: parseFloat(e.target.value) || 1.0 });
        });
    }
    if (desktopLyricsOpacity) {
        desktopLyricsOpacity.addEventListener('input', (e) => {
            const opacity = parseFloat(e.target.value) || 0.92;
            const el = document.getElementById('val-desktop-lyrics-opacity');
            if (el) el.textContent = `${Math.round(opacity * 100)}%`;
            scheduleDesktopLyricsSetting({ opacity });
        });
        desktopLyricsOpacity.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ opacity: parseFloat(e.target.value) || 0.92 });
        });
    }
    if (desktopLyricsTimingOffset) {
        desktopLyricsTimingOffset.addEventListener('input', (e) => {
            const timingOffsetMs = parseInt(e.target.value, 10) || 0;
            const el = document.getElementById('val-desktop-lyrics-timing-offset');
            if (el) {
                el.textContent = timingOffsetMs > 0 ? `+${timingOffsetMs}ms` : `${timingOffsetMs}ms`;
            }
            scheduleDesktopLyricsSetting({ timingOffsetMs });
        });
        desktopLyricsTimingOffset.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ timingOffsetMs: parseInt(e.target.value, 10) || 0 });
        });
    }
    if (desktopLyricsPauseHideSelect) {
        desktopLyricsPauseHideSelect.addEventListener('change', (e) => {
            const val = parseInt(e.target.value, 10);
            updateDesktopLyricsSetting({ pauseHideSeconds: Number.isFinite(val) ? val : 12 });
        });
    }
    if (desktopLyricsAudioReactiveCheckbox) {
        desktopLyricsAudioReactiveCheckbox.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ audioReactive: e.target.checked });
        });
    }
    if (desktopLyricsTrackInfoCheckbox) {
        desktopLyricsTrackInfoCheckbox.addEventListener('change', (e) => {
            updateDesktopLyricsSetting({ showTrackInfo: e.target.checked });
        });
    }

    function updateMultiMonitorSetting(patch) {
        if (!window.visualizerSettings) return;
        const currentMulti = cachedSettings.multiMonitor || {};
        const nextMulti = { ...currentMulti, ...patch };
        cachedSettings.multiMonitor = nextMulti;
        window.visualizerSettings.update({
            multiMonitor: nextMulti
        });
    }

    if (multiMonitorTargetMode) {
        multiMonitorTargetMode.addEventListener('change', (e) => {
            const mode = e.target.value;
            if (multiMonitorCustomContainer) {
                multiMonitorCustomContainer.style.display = mode === 'custom' ? 'block' : 'none';
            }
            updateMultiMonitorSetting({ targetMode: mode });
        });
    }

    if (multiMonitorMirrorCheckbox) {
        multiMonitorMirrorCheckbox.addEventListener('change', (e) => {
            updateMultiMonitorSetting({ mirrorMode: e.target.checked });
        });
    }

    if (multiMonitorSeamCheckbox) {
        multiMonitorSeamCheckbox.addEventListener('change', (e) => {
            updateMultiMonitorSetting({ seamSuppression: e.target.checked });
        });
    }

    if (multiMonitorSplitThemeCheckbox) {
        multiMonitorSplitThemeCheckbox.addEventListener('change', (e) => {
            updateMultiMonitorSetting({ splitTheme: e.target.checked });
        });
    }

    function renderDisplaysList(info, multiMonitorConfig) {
        if (!multiMonitorDisplaysList || !info || !Array.isArray(info.displays)) return;
        multiMonitorDisplaysList.innerHTML = '';

        const customIds = new Set(
            Array.isArray(multiMonitorConfig?.customDisplayIds)
                ? multiMonitorConfig.customDisplayIds.map(String)
                : []
        );

        for (const display of info.displays) {
            const row = document.createElement('div');
            row.style.cssText = 'display: flex; align-items: center; justify-content: space-between; padding: 6px 10px; border-radius: var(--radius-sm); background: rgba(255, 255, 255, 0.03); border: 1px solid rgba(255, 255, 255, 0.06);';

            const infoDiv = document.createElement('div');
            infoDiv.style.cssText = 'display: flex; align-items: center; gap: 8px;';

            const labelSpan = document.createElement('span');
            labelSpan.style.cssText = 'font-size: 13px; font-weight: 500; color: #f1f5f9;';
            labelSpan.textContent = display.label;

            if (display.isPrimary) {
                const badge = document.createElement('span');
                badge.style.cssText = 'font-size: 10px; font-weight: 700; padding: 2px 6px; border-radius: 4px; background: rgba(0, 242, 254, 0.15); color: #00f2fe; text-transform: uppercase;';
                badge.textContent = 'Primary';
                infoDiv.appendChild(badge);
            }
            infoDiv.appendChild(labelSpan);

            const switchLabel = document.createElement('label');
            switchLabel.className = 'switch';
            switchLabel.style.transform = 'scale(0.85)';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.checked = customIds.has(String(display.id));
            checkbox.dataset.displayId = String(display.id);

            checkbox.addEventListener('change', () => {
                const checkedIds = Array.from(
                    multiMonitorDisplaysList.querySelectorAll('input[type="checkbox"]:checked')
                ).map((cb) => cb.dataset.displayId);

                updateMultiMonitorSetting({ customDisplayIds: checkedIds });
            });

            const slider = document.createElement('span');
            slider.className = 'slider-round';

            switchLabel.appendChild(checkbox);
            switchLabel.appendChild(slider);

            row.appendChild(infoDiv);
            row.appendChild(switchLabel);
            multiMonitorDisplaysList.appendChild(row);
        }
    }

    async function refreshDisplaysUI(multiMonitorConfig) {
        if (!window.paralineApp || typeof window.paralineApp.getDisplaysInfo !== 'function') {
            return;
        }

        try {
            currentDisplaysInfo = await window.paralineApp.getDisplaysInfo();
            renderDisplaysList(currentDisplaysInfo, multiMonitorConfig);
        } catch (err) {
            console.error('Failed to get displays info:', err);
        }
    }

    if (window.paralineApp && typeof window.paralineApp.onDisplaysChanged === 'function') {
        window.paralineApp.onDisplaysChanged((newDisplaysInfo) => {
            currentDisplaysInfo = newDisplaysInfo;
            renderDisplaysList(newDisplaysInfo, cachedSettings.multiMonitor);
        });
    }

    const fpsLimitSelector = document.getElementById('fps-limit-selector');
    if (fpsLimitSelector) {
        fpsLimitSelector.addEventListener('change', (e) => {
            updateFpsOutcomeDisplay(e.target.value);
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    fpsLimit: e.target.value
                });
            }
        });
    }

    function updateFpsOutcomeDisplay(val) {
        document.querySelectorAll('.fps-outcome').forEach(el => el.style.display = 'none');
        const targetEl = document.getElementById(`fps-outcome-${val}`);
        if (targetEl) {
            targetEl.style.display = 'block';
        }
    }

    const colorModeSelector = document.getElementById('color-mode-selector');
    if (colorModeSelector) {
        colorModeSelector.addEventListener('change', (e) => {
            if (window.visualizerSettings) {
                window.visualizerSettings.update({
                    colorMode: e.target.value
                });
            }
        });
    }

    // ----------------------------------------
    // PRESET LOGIC (ADVANCED TAB)
    // ----------------------------------------
    const color1 = document.getElementById('color1');
    const color2 = document.getElementById('color2');
    const color3 = document.getElementById('color3');
    const presetSelector = document.getElementById('preset-selector');
    const savePresetBtn = document.getElementById('btn-save-preset');
    const presetNameInput = document.getElementById('preset-name-input');
    const themeProfileSelector = document.getElementById('theme-profile-selector');
    const themeProfileNameInput = document.getElementById('theme-profile-name');

    const btnSaveThemeProfile = document.getElementById('btn-save-theme-profile');
    const btnLoadThemeProfile = document.getElementById('btn-load-theme-profile');
    const btnDeleteThemeProfile = document.getElementById('btn-delete-theme-profile');
    const btnExportThemeProfile = document.getElementById('btn-export-theme-profile');
    const btnImportThemeProfile = document.getElementById('btn-import-theme-profile');
    const btnExportAllSettings = document.getElementById('btn-export-all-settings');
    const btnImportAllSettings = document.getElementById('btn-import-all-settings');
    const btnResetThemeProfile = document.getElementById('btn-reset-theme-profile');
    const btnDuplicateThemeProfile = document.getElementById("btnDuplicateThemeProfile");

    // Names that must not be used as object keys because they shadow prototype
    // properties, which would allow an attacker to corrupt the JS execution
    // context of the settings window via a crafted localStorage value.
    const RESERVED_PRESET_NAMES = new Set([
        "__proto__", "constructor", "prototype",
        "toString", "valueOf", "hasOwnProperty",
        "isPrototypeOf", "propertyIsEnumerable",
        "toLocaleString", "__defineGetter__", "__defineSetter__",
        "__lookupGetter__", "__lookupSetter__"
    ]);

    function isSafePresetName(name) {
        return (
            typeof name === "string" &&
            name.length > 0 &&
            name.length <= 64 &&
            !RESERVED_PRESET_NAMES.has(name)
        );
    }

    // -----------------------------------------------------------------------
    // Aurora preset sanitization
    // -----------------------------------------------------------------------
    // Numeric fields that every Aurora engine profile may contain, with their
    // allowed [min, max] range mirroring settingsStore.js sanitizeAuroraDrift().
    const AURORA_NUMERIC_FIELDS = {
        baseGlowRadius:       [0.1, 3.0],
        peakGlowRadius:       [0.1, 3.0],
        crestBrightness:      [0.1, 3.0],
        bloomStrength:        [0.0, 3.0],
        glowFalloff:          [0.1, 3.0],
        primaryFrequency:     [0.1, 3.0],
        secondaryFrequency:   [0.1, 3.0],
        turbulenceComplexity: [0.1, 3.0],
        motionSmoothness:     [0.1, 3.0],
        driftSpeed:           [0.0, 3.0],
        bassInfluence:        [0.0, 3.0],
        midInfluence:         [0.0, 3.0],
        highShimmer:          [0.0, 3.0],
        audioSmoothing:       [0.1, 3.0],
        peakSensitivity:      [0.1, 3.0],
        ribbonHeight:         [0.1, 3.0],
        ribbonWidth:          [0.1, 3.0],
        edgeSoftness:         [0.1, 3.0],
        layerSeparation:      [0.1, 3.0],
        crestSharpness:       [0.1, 3.0],
        layerCount:           [1,   6],
        backgroundHaze:       [0.0, 3.0],
        foregroundHighlight:  [0.0, 3.0],
        parallaxDepth:        [0.0, 3.0],
        ambientOpacity:       [0.0, 3.0],
        colorSaturation:      [0.0, 3.0],
        atmosphericFade:      [0.0, 3.0],
        edgeFeathering:       [0.0, 3.0]
    };

    /**
     * Accepts a raw value from localStorage and returns a sanitized Aurora
     * engine-profile object, or null if the input is fundamentally invalid.
     *
     * - Only known numeric keys are kept and clamped to their valid ranges.
     * - gradientStops is validated as an array of {pos, color} pairs.
     * - All other keys (including prototype-polluting names) are dropped.
     */
    function sanitizeAuroraPreset(raw) {
        if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;

        const out = {};

        // Validate and clamp every known numeric field
        for (const [field, [min, max]] of Object.entries(AURORA_NUMERIC_FIELDS)) {
            if (Object.prototype.hasOwnProperty.call(raw, field)) {
                const num = parseFloat(raw[field]);
                if (Number.isFinite(num)) {
                    out[field] = field === 'layerCount'
                        ? Math.round(Math.max(min, Math.min(max, num)))
                        : Math.max(min, Math.min(max, num));
                }
            }
        }

        // Validate gradientStops
        if (Array.isArray(raw.gradientStops)) {
            const stops = raw.gradientStops
                .filter(s => s !== null && typeof s === 'object' && !Array.isArray(s))
                .map(s => {
                    const pos = parseFloat(s.pos);
                    const color = typeof s.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(s.color)
                        ? s.color
                        : null;
                    return Number.isFinite(pos) && color ? { pos: Math.max(0, Math.min(1, pos)), color } : null;
                })
                .filter(Boolean);
            if (stops.length >= 2 && stops.length <= 6) {
                out.gradientStops = stops;
            }
        }

        // Require at least one meaningful field to be accepted
        if (Object.keys(out).length === 0) return null;

        return out;
    }

    let presets = {
        "Ocean Blue": ["#00f2fe", "#4facfe", "#8ee2ff"],
        "Sunset": ["#ff512f", "#f09819", "#ffb347"],
        "Cyberpunk": ["#ff003c", "#bf00ff", "#00e5ff"]
    };

    // Load from local storage if available
    const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
    try {
        const savedPresets = localStorage.getItem('paraline_presets');
        if (savedPresets) {
            const parsed = JSON.parse(savedPresets);
            // Only accept plain objects with safe keys and array values.
            if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
                const sanitized = {};
                for (const [key, val] of Object.entries(parsed)) {
                    if (
                        isSafePresetName(key) &&
                        Array.isArray(val) &&
                        val.length === 3 &&
                        val.every(c => typeof c === "string" && HEX_COLOR_RE.test(c))
                    ) {
                        sanitized[key] = val;
                    }
                }
                presets = sanitized;
            }
        }
    } catch(e) {}

    function updatePresetDropdown() {
        presetSelector.innerHTML = '<option value="" disabled selected>Select Preset...</option>';
        Object.keys(presets).forEach(name => {
            const option = document.createElement('option');
            option.value = name;
            option.textContent = name;
            presetSelector.appendChild(option);
        });
    }

    function loadPreset(name) {
        if (presets[name]) {
            color1.value = presets[name][0];
            color2.value = presets[name][1];
            color3.value = presets[name][2];
            dispatchCustomUpdate(); // trigger auto-save
        }
    }

    presetSelector.addEventListener('change', (e) => {
        loadPreset(e.target.value);
    });

    savePresetBtn.addEventListener('click', () => {
        const presetName = presetNameInput.value.trim();
        if (presetName !== "" && isSafePresetName(presetName)) {
            presets[presetName] = [color1.value, color2.value, color3.value];
            updatePresetDropdown();
            presetSelector.value = presetName;
            presetNameInput.value = '';
            
            try {
                localStorage.setItem('paraline_presets', JSON.stringify(presets));
            } catch(e) {}
        }
    });

    updatePresetDropdown();
    async function refreshThemeProfiles(selectedProfileName = "") {
    if (!window.paralineApp) return;

    const profiles = await window.paralineApp.getThemeProfiles();

    themeProfileSelector.innerHTML =
        '<option value="">Select Theme Profile</option>';

    Object.keys(profiles).forEach(profileName => {
        const option = document.createElement('option');

        option.value = profileName;
        option.textContent = profileName;

        themeProfileSelector.appendChild(option);
    });

    if (selectedProfileName && Object.prototype.hasOwnProperty.call(profiles, selectedProfileName)) {
        themeProfileSelector.value = selectedProfileName;
    }
}

refreshThemeProfiles();

    // ----------------------------------------
    // HOTKEY RECORDERS
    // ----------------------------------------
    let activeRecordingKey = null;
    let originalHotkeyVal = '';
    const hotkeyNames = {
        togglePause: 'Pause / Resume',
        toggleHide: 'Hide / Show',
        cycleTheme: 'Cycle Active Theme',
        toggleLyrics: 'Toggle Desktop Lyrics'
    };
    let statusTimeout = null;

    function showHotkeyStatus(message, isError = false, persistent = false) {
        const statusEl = document.getElementById('hotkey-status-msg');
        if (!statusEl) return;
        
        statusEl.textContent = message;
        statusEl.style.color = isError ? '#e74c3c' : '#2ecc71';
        statusEl.style.opacity = '1';
        
        if (statusTimeout) {
            clearTimeout(statusTimeout);
            statusTimeout = null;
        }
        
        if (!persistent) {
            statusTimeout = setTimeout(() => {
                statusEl.style.opacity = '0';
            }, 2500);
        }
    }

    // ----------------------------------------
    // PROFILE STATUS TOAST
    // ----------------------------------------
    const profileStatusTimers = {};

    /**
     * Shows an auto-dismissing inline status message instead of alert().
     * @param {string} elementId  - ID of the .profile-status-msg element
     * @param {string} message    - Text to display
     * @param {boolean} isError   - true for red error style, false for green success
     * @param {boolean} persistent - if true, never auto-hides
     */
    function showProfileStatus(elementId, message, isError = false, persistent = false) {
        const el = document.getElementById(elementId);
        if (!el) return;

        el.textContent = message;
        el.className = 'profile-status-msg ' + (isError ? 'error' : 'success');

        // Trigger reflow so the transition fires even when class was already applied
        // eslint-disable-next-line no-unused-expressions
        el.offsetHeight;
        el.classList.add('visible');

        if (profileStatusTimers[elementId]) {
            clearTimeout(profileStatusTimers[elementId]);
            delete profileStatusTimers[elementId];
        }

        if (!persistent) {
            profileStatusTimers[elementId] = setTimeout(() => {
                el.classList.remove('visible');
            }, 3000);
        }
    }

    // ----------------------------------------
    // INLINE CONFIRM MODAL (replaces window.confirm)
    // ----------------------------------------

    /**
     * Shows a styled, non-blocking confirm dialog and resolves with the user's choice.
     * @param {string} message - Question to ask the user
     * @returns {Promise<boolean>} - resolves true (OK) or false (Cancel)
     */
    function showInlineConfirm(message) {
        return new Promise((resolve) => {
            const modal   = document.getElementById('inline-confirm-modal');
            const textEl  = document.getElementById('inline-confirm-text');
            const btnOk   = document.getElementById('btn-inline-confirm-ok');
            const btnCancel = document.getElementById('btn-inline-confirm-cancel');

            if (!modal || !textEl || !btnOk || !btnCancel) {
                // Fallback to native if DOM elements are missing
                resolve(window.confirm(message));
                return;
            }

            textEl.textContent = message;
            modal.classList.add('visible');

            function cleanup(result) {
                modal.classList.remove('visible');
                btnOk.removeEventListener('click', onOk);
                btnCancel.removeEventListener('click', onCancel);
                modal.removeEventListener('click', onBackdrop);
                resolve(result);
            }

            function onOk()      { cleanup(true);  }
            function onCancel()  { cleanup(false); }
            function onBackdrop(e) {
                if (e.target === modal) cleanup(false);
            }

            btnOk.addEventListener('click', onOk);
            btnCancel.addEventListener('click', onCancel);
            modal.addEventListener('click', onBackdrop);
        });
    }

    function dispatchHotkeyUpdate(settingKey, value) {
        if (!window.visualizerSettings) return;
        if (!cachedSettings.shortcuts) cachedSettings.shortcuts = {};
        cachedSettings.shortcuts[settingKey] = value;
        window.visualizerSettings.update({
            shortcuts: cachedSettings.shortcuts
        });
    }

    function initHotkeySettings() {
        const hotkeys = [
            { inputId: 'hotkey-toggle-pause', btnId: 'btn-edit-toggle-pause', clearBtnId: 'btn-clear-toggle-pause', key: 'togglePause' },
            { inputId: 'hotkey-toggle-hide', btnId: 'btn-edit-toggle-hide', clearBtnId: 'btn-clear-toggle-hide', key: 'toggleHide' },
            { inputId: 'hotkey-cycle-theme', btnId: 'btn-edit-cycle-theme', clearBtnId: 'btn-clear-cycle-theme', key: 'cycleTheme' },
            { inputId: 'hotkey-toggle-lyrics', btnId: 'btn-edit-toggle-lyrics', clearBtnId: 'btn-clear-toggle-lyrics', key: 'toggleLyrics' }
        ];

        hotkeys.forEach(({ inputId, btnId, clearBtnId, key }) => {
            const input = document.getElementById(inputId);
            const btn = document.getElementById(btnId);
            const clearBtn = document.getElementById(clearBtnId);
            if (!input || !btn) return;

            // Handle Clear button click
            if (clearBtn) {
                clearBtn.addEventListener('click', () => {
                    if (activeRecordingKey !== null) return;
                    input.value = 'None';
                    dispatchHotkeyUpdate(key, 'None');
                    showHotkeyStatus(`✓ ${hotkeyNames[key]} hotkey cleared`);
                });
            }

            btn.addEventListener('click', () => {
                if (activeRecordingKey === null) {
                    // Enter Edit Mode
                    activeRecordingKey = key;
                    originalHotkeyVal = input.value;
                    
                    // Suspend global shortcuts in main process so they don't fire and block inputs
                    if (window.paralineApp && typeof window.paralineApp.suspendGlobalShortcuts === 'function') {
                        window.paralineApp.suspendGlobalShortcuts(true);
                    }

                    // Update UI for recording state
                    input.value = '';
                    input.placeholder = 'Press keys...';
                    input.style.borderColor = 'var(--accent)';
                    input.style.boxShadow = '0 0 10px rgba(0, 212, 255, 0.35)';
                    
                    const statusEl = document.getElementById('hotkey-status-msg');
                    if (statusEl) {
                        statusEl.style.opacity = '0';
                    }
                    
                    btn.textContent = 'Cancel';
                    btn.style.borderColor = '#e74c3c';
                    btn.style.color = '#e74c3c';
                    
                    // Disable other buttons and ALL clear buttons
                    hotkeys.forEach(hk => {
                        if (hk.key !== key) {
                            const otherBtn = document.getElementById(hk.btnId);
                            if (otherBtn) otherBtn.disabled = true;
                        }
                        const otherClearBtn = document.getElementById(hk.clearBtnId);
                        if (otherClearBtn) otherClearBtn.disabled = true;
                    });
                    
                    input.focus();
                } else if (activeRecordingKey === key) {
                    // Cancel Edit Mode
                    exitEditMode(key, false);
                }
            });

            input.addEventListener('keydown', (e) => {
                if (activeRecordingKey !== key) {
                    e.preventDefault();
                    e.stopPropagation();
                    return;
                }

                e.preventDefault();
                e.stopPropagation();

                // Discard edit if Escape is pressed
                if (e.key === 'Escape') {
                    exitEditMode(key, false);
                    return;
                }

                // Clear hotkey if Backspace or Delete is pressed
                if (e.key === 'Backspace' || e.key === 'Delete') {
                    input.value = 'None';
                    dispatchHotkeyUpdate(key, 'None');
                    exitEditMode(key, true);
                    showHotkeyStatus(`✓ ${hotkeyNames[key]} hotkey cleared`);
                    return;
                }

                const parts = [];
                if (e.ctrlKey) parts.push('Ctrl');
                if (e.altKey) parts.push('Alt');
                if (e.shiftKey) parts.push('Shift');

                // If currently pressing a pure modifier key, display it in the box with "+..."
                if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) {
                    if (parts.length > 0) {
                        input.value = parts.join('+') + '+...';
                    } else {
                        input.value = '';
                    }
                    return;
                }

                const domToElectronKeyMap = {
                    'ArrowUp': 'Up',
                    'ArrowDown': 'Down',
                    'ArrowLeft': 'Left',
                    'ArrowRight': 'Right',
                    '+': 'Plus',
                    ' ': 'Space'
                };

                let keyName = e.key;
                if (typeof e.code === 'string' && /^Digit[0-9]$/.test(e.code)) {
                    keyName = e.code.slice(5);
                } else if (typeof e.code === 'string' && /^Key[A-Z]$/.test(e.code)) {
                    keyName = e.code.slice(3);
                } else if (domToElectronKeyMap[keyName]) {
                    keyName = domToElectronKeyMap[keyName];
                } else if (keyName.length === 1) {
                    keyName = keyName.toUpperCase();
                }

                // Guard: Require at least one modifier key or a function key
                if (parts.length === 0 && !/^F[1-9][0-2]?$/.test(keyName)) {
                    return;
                }

                parts.push(keyName);
                const shortcutStr = parts.join('+');

                // Check for duplicates
                let duplicateKey = null;
                const currentShortcuts = cachedSettings.shortcuts || {};
                for (const [sKey, sVal] of Object.entries(currentShortcuts)) {
                    if (sKey !== key && sVal && sVal !== 'None' && sVal.toLowerCase().replace(/\s+/g, '') === shortcutStr.toLowerCase().replace(/\s+/g, '')) {
                        duplicateKey = sKey;
                        break;
                    }
                }

                if (duplicateKey) {
                    showHotkeyStatus(`✗ Conflict: Already assigned to "${hotkeyNames[duplicateKey]}"`, true);
                    exitEditMode(key, false);
                    return;
                }

                input.value = shortcutStr;
                dispatchHotkeyUpdate(key, shortcutStr);
                exitEditMode(key, true);
                showHotkeyStatus(`✓ ${hotkeyNames[key]} hotkey updated to ${shortcutStr}`);
            });
            
            // Prevent manual focus / typing without edit mode active
            input.addEventListener('mousedown', (e) => {
                if (activeRecordingKey !== key) {
                    e.preventDefault();
                    input.blur();
                }
            });

            // Handle focus loss
            input.addEventListener('blur', () => {
                setTimeout(() => {
                    if (activeRecordingKey === key && document.activeElement !== btn) {
                        exitEditMode(key, false);
                    }
                }, 150);
            });
        });

        function exitEditMode(key, save = false) {
            const hk = hotkeys.find(h => h.key === key);
            if (!hk) return;
            const input = document.getElementById(hk.inputId);
            const btn = document.getElementById(hk.btnId);
            if (!input || !btn) return;

            activeRecordingKey = null;

            // Re-enable global shortcuts
            if (window.paralineApp && typeof window.paralineApp.suspendGlobalShortcuts === 'function') {
                window.paralineApp.suspendGlobalShortcuts(false);
            }
            
            // Reset input visual style
            input.placeholder = 'Press keys...';
            input.style.borderColor = '';
            input.style.boxShadow = '';
            if (!save) {
                input.value = originalHotkeyVal;
            }

            // Reset button style
            btn.textContent = 'Edit';
            btn.style.borderColor = '';
            btn.style.color = '';

            // Re-enable all buttons
            hotkeys.forEach(h => {
                const otherBtn = document.getElementById(h.btnId);
                if (otherBtn) otherBtn.disabled = false;
                const otherClearBtn = document.getElementById(h.clearBtnId);
                if (otherClearBtn) otherClearBtn.disabled = false;
            });
        }
    }

    initHotkeySettings();

    function checkHotkeyRegistrationFailures(settings) {
        const pauseInput = document.getElementById('hotkey-toggle-pause');
        const hideInput = document.getElementById('hotkey-toggle-hide');
        const cycleInput = document.getElementById('hotkey-cycle-theme');
        const lyricsInput = document.getElementById('hotkey-toggle-lyrics');
        
        const failures = settings.shortcutRegistrationFailures || {};
        const checkFailure = (input, key) => {
            if (!input) return;
            if (failures[key]) {
                input.style.borderColor = '#e74c3c';
                input.style.boxShadow = '0 0 5px rgba(231, 76, 60, 0.35)';
                input.title = 'Failed to register: Shortcut might be in use by another application.';
            } else {
                input.style.borderColor = '';
                input.style.boxShadow = '';
                input.title = '';
            }
        };
        checkFailure(pauseInput, 'togglePause');
        checkFailure(hideInput, 'toggleHide');
        checkFailure(cycleInput, 'cycleTheme');
        checkFailure(lyricsInput, 'toggleLyrics');
        
        const failedNames = [];
        if (failures.togglePause) failedNames.push('Pause / Resume');
        if (failures.toggleHide) failedNames.push('Hide / Show');
        if (failures.cycleTheme) failedNames.push('Cycle Theme');
        if (failures.toggleLyrics) failedNames.push('Toggle Desktop Lyrics');
        
        if (failedNames.length > 0) {
            const msg = `⚠️ Failed to register: "${failedNames.join(', ')}" (taken by another app). Try another hotkey.`;
            showHotkeyStatus(msg, true, true);
        } else {
            const statusEl = document.getElementById('hotkey-status-msg');
            if (statusEl && statusEl.textContent.includes('Failed to register') && !statusTimeout) {
                statusEl.style.opacity = '0';
            }
        }
    }

    // ----------------------------------------
    // SLIDER UPDATES
    // ----------------------------------------
    const thicknessSlider = document.getElementById('customThickness');
    const gapSlider = document.getElementById('customGap');
    const sensitivitySlider = document.getElementById('customSensitivity');
    const speedSlider = document.getElementById('customSpeed');
    const glowSlider = document.getElementById('customGlow');
    const bodySlider = document.getElementById('customBodyOpacity');
    const opacitySlider = document.getElementById('customOpacity');
    
    thicknessSlider.addEventListener('input', (e) => {
        document.getElementById('val-customThickness').textContent = `${e.target.value}`;
        dispatchCustomUpdate();
    });
    gapSlider.addEventListener('input', (e) => {
        document.getElementById('val-customGap').textContent = `${e.target.value}`;
        dispatchCustomUpdate();
    });
    sensitivitySlider.addEventListener('input', (e) => {
        document.getElementById('val-customSensitivity').textContent = `${(e.target.value / 10).toFixed(1)}`;
        dispatchCustomUpdate();
    });
    speedSlider.addEventListener('input', (e) => {
        document.getElementById('val-customSpeed').textContent = `${(e.target.value / 10).toFixed(1)}`;
        dispatchCustomUpdate();
    });
    if (glowSlider) {
        glowSlider.addEventListener('input', (e) => {
            const valGlow = document.getElementById('val-customGlow');
            if (valGlow) valGlow.textContent = `${(e.target.value / 10).toFixed(1)}`;
            dispatchCustomUpdate();
        });
    }

    if (bodySlider) {
        bodySlider.addEventListener('input', (e) => {
            const valBody = document.getElementById('val-customBodyOpacity');
            if (valBody) valBody.textContent = `${e.target.value}%`;
            dispatchCustomUpdate();
        });
    }
    if (opacitySlider) {
        opacitySlider.addEventListener('input', (e) => {
            const valOpacity = document.getElementById('val-customOpacity');
            if (valOpacity) valOpacity.textContent = `${e.target.value}%`;
            dispatchCustomUpdate();
        });
    }
    const beatSensitivitySlider = document.getElementById('customBeatSensitivity');
    const reverseStrengthSlider = document.getElementById('customReverseStrength');
    const switchCooldownSlider = document.getElementById('customSwitchCooldown');

    function dispatchDotParticlesBeatUpdate() {
        if (!window.visualizerSettings) return;
        const sens = parseInt(beatSensitivitySlider.value, 10);
        const reverse = parseInt(reverseStrengthSlider.value, 10);
        const cooldown = parseInt(switchCooldownSlider.value, 10);

        const valBeatSens = document.getElementById('val-customBeatSensitivity');
        const valReverseStr = document.getElementById('val-customReverseStrength');
        const valCooldown = document.getElementById('val-customSwitchCooldown');

        if (valBeatSens) valBeatSens.textContent = (sens / 10).toFixed(1);
        if (valReverseStr) valReverseStr.textContent = (reverse / 10).toFixed(1);
        if (valCooldown) valCooldown.textContent = `${Math.max(0.2, 3.0 - (cooldown / 100) * 2.8).toFixed(1)}s`;

        if (!cachedSettings.dotParticles) cachedSettings.dotParticles = {};
        cachedSettings.dotParticles.customBeatSensitivity = sens;
        cachedSettings.dotParticles.customReverseStrength = reverse;
        cachedSettings.dotParticles.customSwitchCooldown = cooldown;

        window.visualizerSettings.update({
            dotParticles: {
                customBeatSensitivity: sens,
                customReverseStrength: reverse,
                customSwitchCooldown: cooldown
            }
        });
    }

    if (beatSensitivitySlider) {
        beatSensitivitySlider.addEventListener('input', dispatchDotParticlesBeatUpdate);
    }
    if (reverseStrengthSlider) {
        reverseStrengthSlider.addEventListener('input', dispatchDotParticlesBeatUpdate);
    }
    if (switchCooldownSlider) {
        switchCooldownSlider.addEventListener('input', dispatchDotParticlesBeatUpdate);
    }

    function syncThemeUI(themeId) {
        renderThemeSettings(themeId);
        
        // Hide color modulation container for unsupported themes
        const modulationContainer = document.getElementById('color-modulation-container');
        if (modulationContainer) {
            const supportsModulation = (themeId === 'reactiveBorder' || themeId === 'flowBorder');
            modulationContainer.style.display = supportsModulation ? 'block' : 'none';
        }
        
        // Load custom colors of the newly selected theme if they exist, or fall back to global custom colors
        const themeData = cachedSettings[themeId] || {};
        if (themeData.customColors && themeData.customColors.length === 3) {
            color1.value = themeData.customColors[0];
            color2.value = themeData.customColors[1];
            color3.value = themeData.customColors[2];
        } else if (cachedSettings.customColors && cachedSettings.customColors.length === 3) {
            color1.value = cachedSettings.customColors[0];
            color2.value = cachedSettings.customColors[1];
            color3.value = cachedSettings.customColors[2];
        } else {
            color1.value = "#00f2fe";
            color2.value = "#4facfe";
            color3.value = "#8ee2ff";
        }
        
        // Load custom sliders
        thicknessSlider.value = themeData.customThickness || 4;
        gapSlider.value = themeData.customGap || 7;
        sensitivitySlider.value = themeData.customSensitivity || 30;
        speedSlider.value = themeData.customSpeed || 30;
        if (glowSlider) glowSlider.value = themeData.customGlowStrength || themeData.customGlow || 30;
        if (bodySlider) {
            bodySlider.value = themeData.customBodyOpacity || 30;
            const valBody = document.getElementById('val-customBodyOpacity');
            if (valBody) valBody.textContent = `${bodySlider.value}%`;
        }
        if (opacitySlider) {
            opacitySlider.value = typeof themeData.customOpacity === 'number' ? themeData.customOpacity : 60;
            const valOpacity = document.getElementById('val-customOpacity');
            if (valOpacity) valOpacity.textContent = `${opacitySlider.value}%`;
        }
        
        document.getElementById('val-customThickness').textContent = thicknessSlider.value;
        document.getElementById('val-customGap').textContent = gapSlider.value;
        document.getElementById('val-customSensitivity').textContent = (sensitivitySlider.value / 10).toFixed(1);
        document.getElementById('val-customSpeed').textContent = (speedSlider.value / 10).toFixed(1);
        const valGlow = document.getElementById('val-customGlow');
        if (valGlow && glowSlider) valGlow.textContent = (glowSlider.value / 10).toFixed(1);

        // Load dotParticles beat reactiveness controls
        const dpData = cachedSettings.dotParticles || {};
        const beatSens = typeof dpData.customBeatSensitivity === 'number' ? dpData.customBeatSensitivity : 50;
        const revStr = typeof dpData.customReverseStrength === 'number' ? dpData.customReverseStrength : 50;
        const cooldown = typeof dpData.customSwitchCooldown === 'number' ? dpData.customSwitchCooldown : 50;
        if (beatSensitivitySlider) {
            beatSensitivitySlider.value = beatSens;
            const valBeatSens = document.getElementById('val-customBeatSensitivity');
            if (valBeatSens) valBeatSens.textContent = (beatSens / 10).toFixed(1);
        }
        if (reverseStrengthSlider) {
            reverseStrengthSlider.value = revStr;
            const valReverseStr = document.getElementById('val-customReverseStrength');
            if (valReverseStr) valReverseStr.textContent = (revStr / 10).toFixed(1);
        }
        if (switchCooldownSlider) {
            switchCooldownSlider.value = cooldown;
            const valCooldown = document.getElementById('val-customSwitchCooldown');
            if (valCooldown) valCooldown.textContent = `${Math.max(0.2, 3.0 - (cooldown / 100) * 2.8).toFixed(1)}s`;
        }
        updateDotParticlesBeatControlsVisibility();
    }

    // ----------------------------------------
    // AUTO-SAVE / IPC INTEGRATION
    // ----------------------------------------

    function dispatchThemeUpdate() {
        if (!window.visualizerSettings) return;
        if (!themeSelector) return;
        const selectedTheme = themeSelector.value;
        const dropdowns = document.querySelectorAll('#dynamic-theme-settings .theme-trigger');
        
        const themePatch = {};
        dropdowns.forEach(dd => {
            themePatch[dd.dataset.key] = dd.value;
        });

        if (!cachedSettings[selectedTheme]) cachedSettings[selectedTheme] = {};
        Object.assign(cachedSettings[selectedTheme], themePatch);

        window.visualizerSettings.update({
            selectedTheme: selectedTheme,
            [selectedTheme]: themePatch
        });

        updateThemeCustomHintVisibility();
        updateDotParticlesBeatControlsVisibility();
    }

    function dispatchCustomUpdate() {
        if (!window.visualizerSettings) return;
        if (!themeSelector) return;
        const activeTheme = themeSelector.value;
        
        // Let's ensure the dropdown in the UI switches to "custom" if there's a colorStyle equivalent
        const themePatch = {};
        const schema = THEMES_SCHEMA[activeTheme];
        
        const colorKeys = ['tone', 'colorStyle'];
        const thickKeys = ['barThickness', 'borderThickness', 'particleSize', 'braidWidth'];
        const gapKeys = ['barDensity', 'density', 'braidDensity', 'segmentLength'];
        const sensKeys = ['sensitivity', 'intensity', 'speedMode', 'motionStyle', 'flutterStyle'];
        if (activeTheme !== 'synthwaveHorizon') {
            sensKeys.push('speed');
        }
        const speedKeys = ['speed'];
        const glowKeys = ['glowStrength'];

        colorKeys.forEach(k => { if (schema[k]) themePatch[k] = "custom"; });
        thickKeys.forEach(k => { if (schema[k]) themePatch[k] = "custom"; });
        gapKeys.forEach(k => { if (schema[k]) themePatch[k] = "custom"; });
        sensKeys.forEach(k => { if (schema[k]) themePatch[k] = "custom"; });
        glowKeys.forEach(k => {
            if (schema[k] && Array.isArray(schema[k].options) && schema[k].options.includes('custom')) {
                themePatch[k] = "custom";
            }
        });
        if (schema.bodyOpacity && Array.isArray(schema.bodyOpacity.options) && schema.bodyOpacity.options.includes('custom')) {
            themePatch.bodyOpacity = "custom";
        }
        if (schema.opacity && Array.isArray(schema.opacity.options) && schema.opacity.options.includes('custom')) {
            themePatch.opacity = "custom";
        }
        speedKeys.forEach(k => {
            if (schema[k] && Array.isArray(schema[k].options) && schema[k].options.includes('custom')) {
                themePatch[k] = "custom";
            }
        });

        themePatch.customColors = [ color1.value, color2.value, color3.value ];
        themePatch.customThickness = parseInt(thicknessSlider.value, 10);
        themePatch.customGap = parseInt(gapSlider.value, 10);
        if (activeTheme !== 'synthwaveHorizon') {
            themePatch.customSensitivity = parseInt(sensitivitySlider.value, 10);
        }
        themePatch.customSpeed = parseInt(speedSlider.value, 10);
        if (glowSlider) {
            const glowVal = parseInt(glowSlider.value, 10);
            themePatch.customGlow = glowVal;
            themePatch.customGlowStrength = glowVal;
        }
        if (bodySlider) themePatch.customBodyOpacity = parseInt(bodySlider.value, 10);
        if (opacitySlider && schema.opacity) themePatch.customOpacity = parseInt(opacitySlider.value, 10);

        if (!cachedSettings[activeTheme]) cachedSettings[activeTheme] = {};
        Object.assign(cachedSettings[activeTheme], themePatch);
        if (schema.colorStyle) cachedSettings[activeTheme].colorStyle = "custom";
        if (schema.tone) cachedSettings[activeTheme].tone = "custom";
        cachedSettings.customColors = themePatch.customColors;
        renderThemeSettings(activeTheme); // Refresh UI dropdowns to show 'Custom' selected

        window.visualizerSettings.update({
            selectedTheme: activeTheme,
            [activeTheme]: themePatch,
            customColors: themePatch.customColors
        });
    }

    document.querySelectorAll('.custom-trigger').forEach(el => {
        if (el.type === 'color') {
            el.addEventListener('input', dispatchCustomUpdate); 
        }
    });

    // ----------------------------------------
    // ACTIONS & EXTERNAL LINKS
    // ----------------------------------------
    if (window.paralineApp) {
        const btnHide = document.getElementById('btn-hide');
        const btnPause = document.getElementById('btn-pause');
        const btnReload = document.getElementById('btn-reload');
        const btnGithub = document.getElementById('btn-github');
        const btnUpdates = document.getElementById('btn-updates');
        const btnLanding = document.getElementById('btn-landing');
        function isValidProfileName(name) {
            if (typeof name !== "string" || name.trim() === "") {
                return { valid: false, message: "Profile name cannot be empty." };
            }
            if (name.length > 64) {
                return { valid: false, message: "Profile name cannot exceed 64 characters." };
            }
            const reserved = new Set(["__proto__", "constructor", "prototype"]);
            if (reserved.has(name)) {
                return { valid: false, message: `Profile name "${name}" is a reserved system word. Please use a different name.` };
            }
            const safePattern = /^[A-Za-z0-9 _\-()À-ɏ]{1,64}$/;
            if (!safePattern.test(name)) {
                return { valid: false, message: "Profile name contains invalid characters. Use only letters, numbers, spaces, hyphens, underscores, or parentheses." };
            }
            return { valid: true };
        }

        btnSaveThemeProfile.addEventListener('click', async () => {
            const profileName = themeProfileNameInput.value.trim();

            if (!profileName) {
                showProfileStatus('profile-status-msg', "Profile name cannot be empty.", true);
                return;
            }

            const validation = isValidProfileName(profileName);
            if (!validation.valid) {
                showProfileStatus('profile-status-msg', validation.message, true);
                return;
            }

            const result = await window.paralineApp.saveThemeProfile(profileName);
            if (!result) {
                showProfileStatus('profile-status-msg', `Failed to save profile "${profileName}". The name is invalid or rejected by the system.`, true);
                return;
            }

            themeProfileNameInput.value = '';
            showProfileStatus('profile-status-msg', `✓ Theme profile "${profileName}" saved!`);

            refreshThemeProfiles();
        });

        btnLoadThemeProfile.addEventListener('click', async () => {
            const selectedProfile = themeProfileSelector.value;

            if (!selectedProfile) return;

            const settings =
                await window.paralineApp.loadThemeProfile(selectedProfile);

            if (!settings) return;

            // Instantly reloads the page to perfectly synchronize all sliders, colors, and controls in the UI
            location.reload();
        });

        btnDeleteThemeProfile.addEventListener('click', async () => {
            const selectedProfile = themeProfileSelector.value;

            if (!selectedProfile) return;

            await window.paralineApp.deleteThemeProfile(selectedProfile);
            showProfileStatus('profile-status-msg', `✓ Theme profile deleted successfully.`);

            refreshThemeProfiles();
        });

        btnDuplicateThemeProfile.addEventListener("click", async () => {
            const selectedProfile = themeProfileSelector.value;
            if (!selectedProfile) return;

            try {
                const result = await window.paralineApp.duplicateThemeProfile(selectedProfile);

                if (!result || !result.success) {
                    showProfileStatus('profile-status-msg', result?.error || "Failed to duplicate profile", true);
                    return;
                }

                showProfileStatus('profile-status-msg', `✓ Profile duplicated as "${result.profileName}"`);
                await refreshThemeProfiles(result.profileName);
            } catch (error) {
                showProfileStatus('profile-status-msg', "Failed to duplicate profile", true);
                console.error(error);
            }
        });

        btnExportThemeProfile.addEventListener('click', async () => {
            const selectedProfile = themeProfileSelector.value;

            if (!selectedProfile) return;

            const res = await window.paralineApp.exportThemeProfile(selectedProfile);
            if (res && res.success) {
                showProfileStatus('profile-status-msg', "✓ Theme profile exported successfully!");
            }
        });

        btnImportThemeProfile.addEventListener('click', async () => {
            const res = await window.paralineApp.importThemeProfile();

            if (res && res.success) {
                showProfileStatus('profile-status-msg', `✓ Theme profile "${res.profileName}" imported successfully!`);
                refreshThemeProfiles();
            } else if (res && res.error) {
                showProfileStatus('profile-status-msg', `Failed to import theme: ${res.error}`, true);
            }
        });

        if (btnExportAllSettings) {
            btnExportAllSettings.addEventListener('click', async () => {
                const res = await window.paralineApp.exportAllSettings();

                if (res && res.success) {
                    showProfileStatus('backup-status-msg', "✓ Settings backup exported successfully!");
                } else if (res && res.error) {
                    showProfileStatus('backup-status-msg', `Failed to export settings backup: ${res.error}`, true);
                }
            });
        }

        if (btnImportAllSettings) {
            btnImportAllSettings.addEventListener('click', async () => {
                const ok = await showInlineConfirm("Import a settings backup? This will replace your current settings and theme profiles.");
                if (!ok) return;

                const res = await window.paralineApp.importAllSettings();

                if (res && res.success) {
                    showProfileStatus('backup-status-msg', "✓ Settings backup imported! Reloading...");
                    setTimeout(() => location.reload(), 1200);
                } else if (res && res.error) {
                    showProfileStatus('backup-status-msg', `Failed to import settings backup: ${res.error}`, true);
                }
            });
        }

        btnResetThemeProfile.addEventListener('click', async () => {
            const ok = await showInlineConfirm("Are you sure you want to restore default settings? This will reset all your theme customizations.");
            if (ok) {
                await window.paralineApp.resetThemeSettings();
                location.reload();
            }
        });

        btnHide.addEventListener('click', async () => {
            const isHidden = await window.paralineApp.toggleHide();
            updateHideButtonState(isHidden);
        });

        btnPause.addEventListener('click', async () => {
            const isPaused = await window.paralineApp.togglePause();
            updatePauseButtonState(isPaused);
        });

        btnReload.addEventListener('click', () => {
            window.paralineApp.reloadVisualizer();
        });

        btnGithub.addEventListener('click', () => {
            window.paralineApp.openExternal("https://github.com/SamXop123/Paraline");
        });

        btnUpdates.addEventListener('click', () => {
            window.paralineApp.openExternal("https://github.com/SamXop123/Paraline/releases");
        });

        btnLanding.addEventListener('click', () => {
            window.paralineApp.openExternal("https://paraline.vercel.app");
        });

        // ----------------------------------------
        // Contact & Feedback Modal Handling
        // ----------------------------------------
        const btnContact = document.getElementById('btn-contact');
        const btnSidebarContact = document.getElementById('btn-sidebar-contact');
        const contactModal = document.getElementById('contact-modal');
        const btnContactClose = document.getElementById('btn-contact-close');
        const btnContactCancel = document.getElementById('btn-contact-cancel');
        const contactForm = document.getElementById('contact-form');
        const contactStatus = document.getElementById('contact-status-msg');
        const contactSubmitBtn = document.getElementById('btn-contact-submit');
        const contactSubmitText = document.getElementById('contact-submit-text');

        function openContactModal() {
            if (!contactModal) return;
            contactModal.classList.add('visible');
            if (contactStatus) {
                contactStatus.style.display = 'none';
                contactStatus.textContent = '';
                contactStatus.className = 'contact-status-msg';
            }
            const nameInput = document.getElementById('contact-name');
            if (nameInput) {
                setTimeout(() => nameInput.focus(), 80);
            }
        }

        function closeContactModal() {
            if (!contactModal) return;
            contactModal.classList.remove('visible');
            if (contactStatus) {
                contactStatus.style.display = 'none';
            }
        }

        if (btnContact) {
            btnContact.addEventListener('click', openContactModal);
        }
        if (btnSidebarContact) {
            btnSidebarContact.addEventListener('click', openContactModal);
        }
        if (btnContactClose) {
            btnContactClose.addEventListener('click', closeContactModal);
        }
        if (btnContactCancel) {
            btnContactCancel.addEventListener('click', closeContactModal);
        }

        if (contactModal) {
            contactModal.addEventListener('click', (e) => {
                if (e.target === contactModal) {
                    closeContactModal();
                }
            });
        }

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && contactModal && contactModal.classList.contains('visible')) {
                closeContactModal();
            }
        });

        if (window.paralineApp.onOpenContact) {
            window.paralineApp.onOpenContact(() => {
                openContactModal();
            });
        }

        if (contactForm) {
            contactForm.addEventListener('submit', async (e) => {
                e.preventDefault();

                const nameInput = document.getElementById('contact-name');
                const emailInput = document.getElementById('contact-email');
                const subjectInput = document.getElementById('contact-subject');
                const messageInput = document.getElementById('contact-message');

                const name = nameInput ? nameInput.value.trim() : '';
                const email = emailInput ? emailInput.value.trim() : '';
                const subject = subjectInput ? subjectInput.value.trim() : '';
                const message = messageInput ? messageInput.value.trim() : '';

                if (!name || !email || !message) {
                    showContactStatus("Please fill in your name, email, and message.", false);
                    return;
                }

                const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
                if (!emailRegex.test(email)) {
                    showContactStatus("Please enter a valid email address.", false);
                    return;
                }

                if (contactSubmitBtn) {
                    contactSubmitBtn.disabled = true;
                }
                if (contactSubmitText) {
                    contactSubmitText.textContent = "Sending...";
                }

                try {
                    const result = await window.paralineApp.sendContactMessage({
                        name,
                        email,
                        subject,
                        message
                    });

                    if (result && result.success) {
                        showContactStatus("Message sent successfully! Thank you for your feedback.", true);
                        contactForm.reset();
                        setTimeout(() => {
                            closeContactModal();
                        }, 2800);
                    } else {
                        showContactStatus(result?.error || "Failed to send message. Please try again.", false);
                    }
                } catch (err) {
                    console.error("[Contact] Error submitting form:", err);
                    showContactStatus("Network error occurred. Please check your connection and try again.", false);
                } finally {
                    if (contactSubmitBtn) {
                        contactSubmitBtn.disabled = false;
                    }
                    if (contactSubmitText) {
                        contactSubmitText.textContent = "Send Message";
                    }
                }
            });
        }

        function showContactStatus(msg, isSuccess) {
            if (!contactStatus) return;
            contactStatus.style.display = 'flex';
            contactStatus.className = `contact-status-msg ${isSuccess ? 'success' : 'error'}`;
            contactStatus.textContent = `${isSuccess ? '✅ ' : '❌ '}${msg}`;
        }
    }

    function updateHideButtonState(isHidden) {
        const btnHide = document.getElementById('btn-hide');
        if (!btnHide) return;
        if (isHidden) {
            btnHide.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path><circle cx="12" cy="12" r="3"></circle></svg>
                Show Visualizer
            `;
        } else {
            btnHide.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"></path><line x1="1" y1="1" x2="23" y2="23"></line></svg>
                Hide Visualizer
            `;
        }
    }

    function updatePauseButtonState(isPaused) {
        const btnPause = document.getElementById('btn-pause');
        if (!btnPause) return;
        if (isPaused) {
            btnPause.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="5 3 19 12 5 21 5 3"></polygon></svg>
                Resume Visualizer
            `;
        } else {
            btnPause.innerHTML = `
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="4" width="4" height="16"></rect><rect x="14" y="4" width="4" height="16"></rect></svg>
                Pause Visualizer
            `;
        }
    }

    // Load Initial State
    if (window.visualizerSettings) {
        window.visualizerSettings.get().then(settings => {
            cachedSettings = settings || {};
            
            updatePauseButtonState(settings.paused);
            updateHideButtonState(settings.hidden);
            
            if (settings.version) {
                const versionBadge = document.querySelector('.sidebar-version');
                if (versionBadge) {
                    versionBadge.textContent = `v${settings.version}`;
                }
                const aboutVersionBadge = document.querySelector('.about-version-badge');
                if (aboutVersionBadge) {
                    aboutVersionBadge.textContent = `v${settings.version} — Stable Release`;
                }
            }
            
            if (themeSelector) {
                if (settings.selectedTheme) {
                    themeSelector.value = settings.selectedTheme;
                    syncThemeUI(settings.selectedTheme);
                } else {
                    themeSelector.value = "ambientWave";
                    syncThemeUI("ambientWave");
                }
            }

            if (performanceModeSelector && settings.performanceMode) {
                performanceModeSelector.value = settings.performanceMode;
            }

            if (settings.colorMode) {
                colorModeSelector.value = settings.colorMode;
            }
            
            const alwaysOnTopCheckbox = document.getElementById('always-on-top-checkbox');
            if (alwaysOnTopCheckbox) {
                alwaysOnTopCheckbox.checked = settings.alwaysOnTop !== false;
            }

            const launchCheckbox = document.getElementById('launch-on-startup-checkbox');
            if (launchCheckbox) {
                launchCheckbox.checked = !!settings.launchOnStartup;
            }
            
            if (settings.fpsLimit) {
                const selector = document.getElementById('fps-limit-selector');
                if (selector) {
                    selector.value = settings.fpsLimit;
                    updateFpsOutcomeDisplay(settings.fpsLimit);
                }
            }

            // Load global hotkeys
            if (settings.shortcuts) {
                const pauseInput = document.getElementById('hotkey-toggle-pause');
                const hideInput = document.getElementById('hotkey-toggle-hide');
                const cycleInput = document.getElementById('hotkey-cycle-theme');
                const lyricsInput = document.getElementById('hotkey-toggle-lyrics');
                if (pauseInput) pauseInput.value = settings.shortcuts.togglePause || 'None';
                if (hideInput) hideInput.value = settings.shortcuts.toggleHide || 'None';
                if (cycleInput) cycleInput.value = settings.shortcuts.cycleTheme || 'None';
                if (lyricsInput) lyricsInput.value = settings.shortcuts.toggleLyrics || 'None';
                if (lyricsShortcutBadge) lyricsShortcutBadge.textContent = settings.shortcuts.toggleLyrics || 'None';
            }
            checkHotkeyRegistrationFailures(settings);

            // Load theme automation settings
            if (settings.themeAutomation) {
                const automation = settings.themeAutomation;
                if (enableThemeAutomation) {
                    enableThemeAutomation.checked = !!automation.enabled;
                    toggleAutoControls(automation.enabled);
                }
                if (intervalMinutes) {
                    intervalMinutes.value = automation.checkIntervalMinutes || 30;
                }
                if (dayThemeSelect) {
                    dayThemeSelect.value = automation.dayTheme || "ambientWave";
                }
                if (nightThemeSelect) {
                    nightThemeSelect.value = automation.nightTheme || "reactiveBorder";
                }
                const dayStart = automation.dayStartHour !== undefined ? automation.dayStartHour : 6;
                const nightStart = automation.nightStartHour !== undefined ? automation.nightStartHour : 18;
                if (dayStartHourInput) {
                    dayStartHourInput.value = dayStart;
                }
                if (nightStartHourInput) {
                    nightStartHourInput.value = nightStart;
                }
                updateThemeLabels(dayStart, nightStart);
            }

            // Load focus mode settings
            if (settings.focusMode) {
                const fm = settings.focusMode;
                if (focusModeCheckbox) {
                    focusModeCheckbox.checked = !!fm.enabled;
                    toggleFocusModeControls(fm.enabled);
                }
                if (focusModeDimOpacity) {
                    const pct = Math.round((fm.dimOpacity !== undefined ? fm.dimOpacity : 0.1) * 100);
                    focusModeDimOpacity.value = pct;
                    const valEl = document.getElementById('val-focus-mode-dim-opacity');
                    if (valEl) valEl.textContent = `${pct}%`;
                }
                if (focusModeIdleTimeout) {
                    const secs = fm.idleTimeout !== undefined ? fm.idleTimeout : 5;
                    focusModeIdleTimeout.value = secs;
                    const valEl = document.getElementById('val-focus-mode-idle-timeout');
                    if (valEl) valEl.textContent = `${secs}s`;
                }
                if (focusModeTransitionDuration) {
                    const duration = fm.transitionDuration !== undefined ? fm.transitionDuration : 1.5;
                    focusModeTransitionDuration.value = duration;
                    const valEl = document.getElementById('val-focus-mode-transition-duration');
                    if (valEl) valEl.textContent = `${duration.toFixed(1)}s`;
                }
            }

            // Load color modulation settings
            if (settings.colorModulation) {
                const mod = settings.colorModulation;
                const modeVal = mod.enabled ? mod.mode : 'none';
                if (colorModulationMode) {
                    colorModulationMode.value = modeVal;
                    toggleColorModulationControls(modeVal);
                }
                if (colorModulationSensitivity) {
                    const sens = mod.sensitivity !== undefined ? mod.sensitivity : 1.3;
                    colorModulationSensitivity.value = sens;
                    const valEl = document.getElementById('val-color-modulation-sensitivity');
                    if (valEl) valEl.textContent = sens.toFixed(1);
                }
                if (colorModulationSpeed) {
                    const speed = mod.transitionSpeed !== undefined ? mod.transitionSpeed : 0.10;
                    colorModulationSpeed.value = speed;
                    const valEl = document.getElementById('val-color-modulation-speed');
                    if (valEl) valEl.textContent = speed.toFixed(2);
                }
            }

            // Load Dual Theme settings
            if (settings.dualTheme) {
                const dual = settings.dualTheme;
                const enabled = !!dual.enabled;
                if (toggleDualTheme) {
                    toggleDualTheme.checked = enabled;
                }
                toggleDualThemeUI(enabled);

                const currentPrimary = settings.selectedTheme || 'ambientWave';
                updateSecondaryThemeOptions(currentPrimary);

                if (secondaryThemeSelector && dual.secondaryTheme) {
                    secondaryThemeSelector.value = dual.secondaryTheme;
                    renderSecondaryThemeSettings(dual.secondaryTheme);
                }

                if (secondaryThemeOpacity && dual.opacity !== undefined) {
                    secondaryThemeOpacity.value = dual.opacity;
                    const valEl = document.getElementById('val-secondary-theme-opacity');
                    if (valEl) valEl.textContent = `${Math.round(dual.opacity * 100)}%`;
                }
            }

            // Load Multi-Monitor settings
            if (settings.multiMonitor) {
                const mm = settings.multiMonitor;
                if (multiMonitorTargetMode && mm.targetMode) {
                    multiMonitorTargetMode.value = mm.targetMode;
                    if (multiMonitorCustomContainer) {
                        multiMonitorCustomContainer.style.display = mm.targetMode === 'custom' ? 'block' : 'none';
                    }
                }
                if (multiMonitorMirrorCheckbox && mm.mirrorMode !== undefined) {
                    multiMonitorMirrorCheckbox.checked = !!mm.mirrorMode;
                }
                if (multiMonitorSeamCheckbox && mm.seamSuppression !== undefined) {
                    multiMonitorSeamCheckbox.checked = !!mm.seamSuppression;
                }
                if (multiMonitorSplitThemeCheckbox && mm.splitTheme !== undefined) {
                    multiMonitorSplitThemeCheckbox.checked = !!mm.splitTheme;
                }
                refreshDisplaysUI(mm);
            }

            // Load Desktop Lyrics settings
            if (settings.desktopLyrics) {
                applyDesktopLyricsUI(settings.desktopLyrics);
            }
            
            // set custom variables into UI if they exist globally or on the active theme
            const activeThemeData = settings[settings.selectedTheme] || {};
            if (activeThemeData.customColors && activeThemeData.customColors.length === 3) {
                color1.value = activeThemeData.customColors[0];
                color2.value = activeThemeData.customColors[1];
                color3.value = activeThemeData.customColors[2];
            } else if (settings.customColors && settings.customColors.length === 3) {
                color1.value = settings.customColors[0];
                color2.value = settings.customColors[1];
                color3.value = settings.customColors[2];
            }
            
            const activeData = settings[settings.selectedTheme] || {};
            if (activeData.customThickness) thicknessSlider.value = activeData.customThickness;
            if (activeData.customGap) gapSlider.value = activeData.customGap;
            if (activeData.customSensitivity) sensitivitySlider.value = activeData.customSensitivity;
            if (activeData.customSpeed) speedSlider.value = activeData.customSpeed;
            if (glowSlider && (activeData.customGlowStrength || activeData.customGlow)) {
                glowSlider.value = activeData.customGlowStrength || activeData.customGlow;
            }
            if (bodySlider && activeData.customBodyOpacity) {
                bodySlider.value = activeData.customBodyOpacity;
                const valBody = document.getElementById('val-customBodyOpacity');
                if (valBody) valBody.textContent = `${bodySlider.value}%`;
            }
            if (opacitySlider) {
                opacitySlider.value = typeof activeData.customOpacity === 'number' ? activeData.customOpacity : 60;
                const valOpacity = document.getElementById('val-customOpacity');
                if (valOpacity) valOpacity.textContent = `${opacitySlider.value}%`;
            }
            
            document.getElementById('val-customThickness').textContent = thicknessSlider.value;
            document.getElementById('val-customGap').textContent = gapSlider.value;
            document.getElementById('val-customSensitivity').textContent = (sensitivitySlider.value / 10).toFixed(1);
            document.getElementById('val-customSpeed').textContent = (speedSlider.value / 10).toFixed(1);
            const valGlow = document.getElementById('val-customGlow');
            if (valGlow && glowSlider) valGlow.textContent = (glowSlider.value / 10).toFixed(1);

            if (settings.dotParticles) {
                const dp = settings.dotParticles;
                const beatSens = typeof dp.customBeatSensitivity === 'number' ? dp.customBeatSensitivity : 50;
                const revStr = typeof dp.customReverseStrength === 'number' ? dp.customReverseStrength : 50;
                const cooldown = typeof dp.customSwitchCooldown === 'number' ? dp.customSwitchCooldown : 50;
                if (beatSensitivitySlider) {
                    beatSensitivitySlider.value = beatSens;
                    const valEl = document.getElementById('val-customBeatSensitivity');
                    if (valEl) valEl.textContent = (beatSens / 10).toFixed(1);
                }
                if (reverseStrengthSlider) {
                    reverseStrengthSlider.value = revStr;
                    const valEl = document.getElementById('val-customReverseStrength');
                    if (valEl) valEl.textContent = (revStr / 10).toFixed(1);
                }
                if (switchCooldownSlider) {
                    switchCooldownSlider.value = cooldown;
                    const valEl = document.getElementById('val-customSwitchCooldown');
                    if (valEl) valEl.textContent = `${Math.max(0.2, 3.0 - (cooldown / 100) * 2.8).toFixed(1)}s`;
                }
            }
            updateDotParticlesBeatControlsVisibility();
        });

        // Realtime dynamic synchronization when toggled from the tray context menu
        window.visualizerSettings.onChange((nextSettings) => {
            Object.assign(cachedSettings, nextSettings);

            if (nextSettings.version) {
                const versionBadge = document.querySelector('.sidebar-version');
                if (versionBadge) {
                    versionBadge.textContent = `v${nextSettings.version}`;
                }
                const aboutVersionBadge = document.querySelector('.about-version-badge');
                if (aboutVersionBadge) {
                    aboutVersionBadge.textContent = `v${nextSettings.version} — Stable Release`;
                }
            }

            if (nextSettings.selectedTheme !== undefined && themeSelector) {
                if (themeSelector.value !== nextSettings.selectedTheme) {
                    themeSelector.value = nextSettings.selectedTheme;
                    syncThemeUI(nextSettings.selectedTheme);
                }
            }
            
            // Sync global hotkeys
            if (nextSettings.shortcuts) {
                const pauseInput = document.getElementById('hotkey-toggle-pause');
                const hideInput = document.getElementById('hotkey-toggle-hide');
                const cycleInput = document.getElementById('hotkey-cycle-theme');
                const lyricsInput = document.getElementById('hotkey-toggle-lyrics');
                if (pauseInput && nextSettings.shortcuts.togglePause !== undefined && activeRecordingKey !== 'togglePause') {
                    pauseInput.value = nextSettings.shortcuts.togglePause || 'None';
                }
                if (hideInput && nextSettings.shortcuts.toggleHide !== undefined && activeRecordingKey !== 'toggleHide') {
                    hideInput.value = nextSettings.shortcuts.toggleHide || 'None';
                }
                if (cycleInput && nextSettings.shortcuts.cycleTheme !== undefined && activeRecordingKey !== 'cycleTheme') {
                    cycleInput.value = nextSettings.shortcuts.cycleTheme || 'None';
                }
                if (lyricsInput && nextSettings.shortcuts.toggleLyrics !== undefined && activeRecordingKey !== 'toggleLyrics') {
                    lyricsInput.value = nextSettings.shortcuts.toggleLyrics || 'None';
                }
                if (lyricsShortcutBadge && nextSettings.shortcuts.toggleLyrics !== undefined) {
                    lyricsShortcutBadge.textContent = nextSettings.shortcuts.toggleLyrics || 'None';
                    if (latestLyricsStatus && !latestLyricsStatus.enabled) {
                        renderLyricsStatusCard(latestLyricsStatus);
                    }
                }
            }
            checkHotkeyRegistrationFailures(nextSettings);

            // Sync theme automation properties if updated from outside
            if (nextSettings.themeAutomation) {
                const automation = nextSettings.themeAutomation;
                if (enableThemeAutomation && automation.enabled !== undefined) {
                    enableThemeAutomation.checked = !!automation.enabled;
                    toggleAutoControls(automation.enabled);
                }
                if (intervalMinutes && automation.checkIntervalMinutes !== undefined) {
                    intervalMinutes.value = automation.checkIntervalMinutes;
                }
                if (dayThemeSelect && automation.dayTheme !== undefined) {
                    dayThemeSelect.value = automation.dayTheme;
                }
                if (nightThemeSelect && automation.nightTheme !== undefined) {
                    nightThemeSelect.value = automation.nightTheme;
                }
                if (dayStartHourInput && automation.dayStartHour !== undefined) {
                    dayStartHourInput.value = automation.dayStartHour;
                }
                if (nightStartHourInput && automation.nightStartHour !== undefined) {
                    nightStartHourInput.value = automation.nightStartHour;
                }
                const dayStart = automation.dayStartHour !== undefined ? automation.dayStartHour : (cachedSettings.themeAutomation?.dayStartHour ?? 6);
                const nightStart = automation.nightStartHour !== undefined ? automation.nightStartHour : (cachedSettings.themeAutomation?.nightStartHour ?? 18);
                updateThemeLabels(dayStart, nightStart);
            }

            // Sync focus mode properties if updated from outside
            if (nextSettings.focusMode) {
                const fm = nextSettings.focusMode;
                if (focusModeCheckbox && fm.enabled !== undefined) {
                    focusModeCheckbox.checked = !!fm.enabled;
                    toggleFocusModeControls(fm.enabled);
                }
                if (focusModeDimOpacity && fm.dimOpacity !== undefined) {
                    const pct = Math.round(fm.dimOpacity * 100);
                    focusModeDimOpacity.value = pct;
                    const valEl = document.getElementById('val-focus-mode-dim-opacity');
                    if (valEl) valEl.textContent = `${pct}%`;
                }
                if (focusModeIdleTimeout && fm.idleTimeout !== undefined) {
                    focusModeIdleTimeout.value = fm.idleTimeout;
                    const valEl = document.getElementById('val-focus-mode-idle-timeout');
                    if (valEl) valEl.textContent = `${fm.idleTimeout}s`;
                }
                if (focusModeTransitionDuration && fm.transitionDuration !== undefined) {
                    focusModeTransitionDuration.value = fm.transitionDuration;
                    const valEl = document.getElementById('val-focus-mode-transition-duration');
                    if (valEl) valEl.textContent = `${fm.transitionDuration.toFixed(1)}s`;
                }
            }

            // Sync color modulation settings
            if (nextSettings.colorModulation) {
                const mod = nextSettings.colorModulation;
                if (mod.enabled !== undefined || mod.mode !== undefined) {
                    const enabled = mod.enabled !== undefined ? mod.enabled : (cachedSettings.colorModulation?.enabled ?? false);
                    const mode = mod.mode !== undefined ? mod.mode : (cachedSettings.colorModulation?.mode ?? 'amplitude');
                    const modeVal = enabled ? mode : 'none';
                    if (colorModulationMode) {
                        colorModulationMode.value = modeVal;
                        toggleColorModulationControls(modeVal);
                    }
                }
                if (colorModulationSensitivity && mod.sensitivity !== undefined) {
                    colorModulationSensitivity.value = mod.sensitivity;
                    const valEl = document.getElementById('val-color-modulation-sensitivity');
                    if (valEl) valEl.textContent = mod.sensitivity.toFixed(1);
                }
                if (colorModulationSpeed && mod.transitionSpeed !== undefined) {
                    colorModulationSpeed.value = mod.transitionSpeed;
                    const valEl = document.getElementById('val-color-modulation-speed');
                    if (valEl) valEl.textContent = mod.transitionSpeed.toFixed(2);
                }
            }

            // Sync Dual Theme settings
            if (nextSettings.selectedTheme !== undefined) {
                updateSecondaryThemeOptions(nextSettings.selectedTheme);
                if (
                    secondaryThemeSelector &&
                    secondaryThemeSelector.value === nextSettings.selectedTheme &&
                    (!nextSettings.dualTheme || nextSettings.dualTheme.secondaryTheme === undefined)
                ) {
                    secondaryThemeSelector.value = 'none';
                    renderSecondaryThemeSettings('none');
                }
            }

            if (nextSettings.dualTheme) {
                const dual = nextSettings.dualTheme;
                if (dual.enabled !== undefined && toggleDualTheme) {
                    toggleDualTheme.checked = !!dual.enabled;
                    toggleDualThemeUI(!!dual.enabled);
                }
                if (dual.secondaryTheme !== undefined && secondaryThemeSelector) {
                    secondaryThemeSelector.value = dual.secondaryTheme;
                    renderSecondaryThemeSettings(dual.secondaryTheme);
                }
                if (dual.opacity !== undefined && secondaryThemeOpacity) {
                    secondaryThemeOpacity.value = dual.opacity;
                    const valEl = document.getElementById('val-secondary-theme-opacity');
                    if (valEl) valEl.textContent = `${Math.round(dual.opacity * 100)}%`;
                }
            }

            const currentPrimaryTheme = themeSelector ? themeSelector.value : null;
            if (currentPrimaryTheme && nextSettings[currentPrimaryTheme]) {
                const themeData = nextSettings[currentPrimaryTheme];
                const primaryDropdowns = document.querySelectorAll('#dynamic-theme-settings .theme-trigger');
                primaryDropdowns.forEach(dd => {
                    const key = dd.dataset.key;
                    if (themeData[key] !== undefined && dd.value !== themeData[key]) {
                        dd.value = themeData[key];
                    }
                });
                updateThemeCustomHintVisibility();
                if (Array.isArray(themeData.customColors) && themeData.customColors.length === 3) {
                    if (color1) color1.value = themeData.customColors[0];
                    if (color2) color2.value = themeData.customColors[1];
                    if (color3) color3.value = themeData.customColors[2];
                }
                if (typeof themeData.customThickness === 'number' && thicknessSlider) {
                    thicknessSlider.value = themeData.customThickness;
                    const valEl = document.getElementById('val-customThickness');
                    if (valEl) valEl.textContent = themeData.customThickness;
                }
                if (typeof themeData.customGap === 'number' && gapSlider) {
                    gapSlider.value = themeData.customGap;
                    const valEl = document.getElementById('val-customGap');
                    if (valEl) valEl.textContent = themeData.customGap;
                }
                if (typeof themeData.customSensitivity === 'number' && sensitivitySlider) {
                    sensitivitySlider.value = themeData.customSensitivity;
                    const valEl = document.getElementById('val-customSensitivity');
                    if (valEl) valEl.textContent = (themeData.customSensitivity / 10).toFixed(1);
                }
                if (typeof themeData.customSpeed === 'number' && speedSlider) {
                    speedSlider.value = themeData.customSpeed;
                    const valEl = document.getElementById('val-customSpeed');
                    if (valEl) valEl.textContent = (themeData.customSpeed / 10).toFixed(1);
                }
                const nextGlow = themeData.customGlowStrength ?? themeData.customGlow;
                if (typeof nextGlow === 'number' && glowSlider) {
                    glowSlider.value = nextGlow;
                    const valEl = document.getElementById('val-customGlow');
                    if (valEl) valEl.textContent = (nextGlow / 10).toFixed(1);
                }
                if (typeof themeData.customBodyOpacity === 'number' && bodySlider) {
                    bodySlider.value = themeData.customBodyOpacity;
                    const valEl = document.getElementById('val-customBodyOpacity');
                    if (valEl) valEl.textContent = `${themeData.customBodyOpacity}%`;
                }
                updateDotParticlesBeatControlsVisibility();
            }

            if (nextSettings.dotParticles) {
                const dp = nextSettings.dotParticles;
                if (beatSensitivitySlider && typeof dp.customBeatSensitivity === 'number') {
                    beatSensitivitySlider.value = dp.customBeatSensitivity;
                    const valEl = document.getElementById('val-customBeatSensitivity');
                    if (valEl) valEl.textContent = (dp.customBeatSensitivity / 10).toFixed(1);
                }
                if (reverseStrengthSlider && typeof dp.customReverseStrength === 'number') {
                    reverseStrengthSlider.value = dp.customReverseStrength;
                    const valEl = document.getElementById('val-customReverseStrength');
                    if (valEl) valEl.textContent = (dp.customReverseStrength / 10).toFixed(1);
                }
                if (switchCooldownSlider && typeof dp.customSwitchCooldown === 'number') {
                    switchCooldownSlider.value = dp.customSwitchCooldown;
                    const valEl = document.getElementById('val-customSwitchCooldown');
                    if (valEl) valEl.textContent = `${Math.max(0.2, 3.0 - (dp.customSwitchCooldown / 100) * 2.8).toFixed(1)}s`;
                }
                updateDotParticlesBeatControlsVisibility();
            }

            const currentSecTheme = secondaryThemeSelector ? secondaryThemeSelector.value : null;
            if (currentSecTheme && currentSecTheme !== 'none' && nextSettings[currentSecTheme]) {
                const secDropdowns = document.querySelectorAll('#dynamic-secondary-theme-settings .secondary-theme-trigger');
                secDropdowns.forEach(dd => {
                    const key = dd.dataset.key;
                    if (nextSettings[currentSecTheme][key] !== undefined && dd.value !== nextSettings[currentSecTheme][key]) {
                        dd.value = nextSettings[currentSecTheme][key];
                    }
                });
            }

            if (nextSettings.paused !== undefined) {
                updatePauseButtonState(nextSettings.paused);
            }
            if (nextSettings.hidden !== undefined) {
                updateHideButtonState(nextSettings.hidden);
            }
            if (nextSettings.alwaysOnTop !== undefined) {
                const checkbox = document.getElementById('always-on-top-checkbox');
                if (checkbox) {
                    checkbox.checked = nextSettings.alwaysOnTop !== false;
                }
            }
            if (nextSettings.launchOnStartup !== undefined) {
                const checkbox = document.getElementById('launch-on-startup-checkbox');
                if (checkbox) {
                    checkbox.checked = !!nextSettings.launchOnStartup;
                }
            }
            if (nextSettings.fpsLimit !== undefined) {
                const selector = document.getElementById('fps-limit-selector');
                if (selector) {
                    selector.value = nextSettings.fpsLimit;
                    updateFpsOutcomeDisplay(nextSettings.fpsLimit);
                }
            }
            // Sync Aurora advanced controls if they are currently visible
            if (themeSelector && themeSelector.value === 'auroraDrift' && nextSettings.auroraDrift) {
                cachedSettings.auroraDrift = { ...(cachedSettings.auroraDrift || {}), ...nextSettings.auroraDrift };
                syncAuroraUI();
            }
            if (nextSettings.colorMode !== undefined && colorModeSelector) {
                colorModeSelector.value = nextSettings.colorMode;
            }
            if (nextSettings.multiMonitor !== undefined) {
                const mm = nextSettings.multiMonitor;
                if (multiMonitorTargetMode && mm.targetMode !== undefined) {
                    multiMonitorTargetMode.value = mm.targetMode;
                    if (multiMonitorCustomContainer) {
                        multiMonitorCustomContainer.style.display = mm.targetMode === 'custom' ? 'block' : 'none';
                    }
                }
                if (multiMonitorMirrorCheckbox && mm.mirrorMode !== undefined) {
                    multiMonitorMirrorCheckbox.checked = !!mm.mirrorMode;
                }
                if (multiMonitorSeamCheckbox && mm.seamSuppression !== undefined) {
                    multiMonitorSeamCheckbox.checked = !!mm.seamSuppression;
                }
                if (multiMonitorSplitThemeCheckbox && mm.splitTheme !== undefined) {
                    multiMonitorSplitThemeCheckbox.checked = !!mm.splitTheme;
                }
                if (currentDisplaysInfo) {
                    renderDisplaysList(currentDisplaysInfo, mm);
                } else {
                    refreshDisplaysUI(mm);
                }
            }
            if (nextSettings.desktopLyrics !== undefined) {
                cachedSettings.desktopLyrics = nextSettings.desktopLyrics;
                applyDesktopLyricsUI(nextSettings.desktopLyrics);
            }
        });
    } else {
        renderThemeSettings("ambientWave");
    }

    // ============================================================
    // PREMIUM ADVANCED SETTINGS SYSTEM — AURORA DRIFT ENGINE
    // ============================================================

    const AURORA_PRESETS = {
        dreamscape: {
            gradientStops: [
                { pos: 0.0, color: "#2e0854" },
                { pos: 0.4, color: "#180b6b" },
                { pos: 0.7, color: "#0077ff" },
                { pos: 1.0, color: "#00f2fe" }
            ],
            baseGlowRadius: 1.25,
            peakGlowRadius: 0.8,
            crestBrightness: 0.75,
            bloomStrength: 0.85,
            glowFalloff: 1.3,
            primaryFrequency: 0.65,
            secondaryFrequency: 0.7,
            turbulenceComplexity: 0.6,
            motionSmoothness: 1.8,
            driftSpeed: 0.5,
            bassInfluence: 0.6,
            midInfluence: 0.75,
            highShimmer: 0.4,
            audioSmoothing: 1.4,
            peakSensitivity: 0.6,
            ribbonHeight: 1.1,
            ribbonWidth: 1.2,
            edgeSoftness: 1.5,
            layerSeparation: 1.3,
            crestSharpness: 0.6,
            layerCount: 4,
            backgroundHaze: 1.4,
            foregroundHighlight: 0.65,
            parallaxDepth: 0.85,
            ambientOpacity: 1.35,
            colorSaturation: 0.85,
            atmosphericFade: 1.4,
            edgeFeathering: 1.5
        },
        neonStorm: {
            gradientStops: [
                { pos: 0.0, color: "#ff007f" },
                { pos: 0.35, color: "#7f00ff" },
                { pos: 0.65, color: "#00e5ff" },
                { pos: 1.0, color: "#ff512f" }
            ],
            baseGlowRadius: 0.85,
            peakGlowRadius: 1.85,
            crestBrightness: 1.6,
            bloomStrength: 1.8,
            glowFalloff: 0.75,
            primaryFrequency: 1.55,
            secondaryFrequency: 1.6,
            turbulenceComplexity: 1.65,
            motionSmoothness: 0.6,
            driftSpeed: 1.6,
            bassInfluence: 1.9,
            midInfluence: 1.6,
            highShimmer: 1.85,
            audioSmoothing: 0.65,
            peakSensitivity: 1.75,
            ribbonHeight: 1.55,
            ribbonWidth: 0.95,
            edgeSoftness: 0.65,
            layerSeparation: 0.85,
            crestSharpness: 1.8,
            layerCount: 6,
            backgroundHaze: 0.6,
            foregroundHighlight: 1.8,
            parallaxDepth: 1.45,
            ambientOpacity: 0.65,
            colorSaturation: 1.75,
            atmosphericFade: 0.75,
            edgeFeathering: 0.8
        },
        frozenSky: {
            gradientStops: [
                { pos: 0.0, color: "#e6f8ff" },
                { pos: 0.35, color: "#b3e5fc" },
                { pos: 0.7, color: "#81d4fa" },
                { pos: 1.0, color: "#0288d1" }
            ],
            baseGlowRadius: 1.5,
            peakGlowRadius: 0.6,
            crestBrightness: 0.65,
            bloomStrength: 0.9,
            glowFalloff: 1.6,
            primaryFrequency: 0.45,
            secondaryFrequency: 0.55,
            turbulenceComplexity: 0.45,
            motionSmoothness: 2.2,
            driftSpeed: 0.35,
            bassInfluence: 0.3,
            midInfluence: 0.45,
            highShimmer: 0.3,
            audioSmoothing: 1.8,
            peakSensitivity: 0.4,
            ribbonHeight: 0.8,
            ribbonWidth: 1.35,
            edgeSoftness: 1.8,
            layerSeparation: 1.6,
            crestSharpness: 0.45,
            layerCount: 3,
            backgroundHaze: 1.75,
            foregroundHighlight: 0.45,
            parallaxDepth: 0.6,
            ambientOpacity: 1.6,
            colorSaturation: 0.55,
            atmosphericFade: 1.75,
            edgeFeathering: 1.8
        },
        deepCosmos: {
            gradientStops: [
                { pos: 0.0, color: "#0d0221" },
                { pos: 0.3, color: "#00e5ff" },
                { pos: 0.6, color: "#00ff7f" },
                { pos: 1.0, color: "#ff007f" }
            ],
            baseGlowRadius: 1.15,
            peakGlowRadius: 1.35,
            crestBrightness: 1.25,
            bloomStrength: 1.35,
            glowFalloff: 1.1,
            primaryFrequency: 1.0,
            secondaryFrequency: 1.15,
            turbulenceComplexity: 1.1,
            motionSmoothness: 1.1,
            driftSpeed: 1.0,
            bassInfluence: 1.2,
            midInfluence: 1.15,
            highShimmer: 1.25,
            audioSmoothing: 0.95,
            peakSensitivity: 1.1,
            ribbonHeight: 1.15,
            ribbonWidth: 1.1,
            edgeSoftness: 1.0,
            layerSeparation: 1.1,
            crestSharpness: 1.15,
            layerCount: 5,
            backgroundHaze: 1.15,
            foregroundHighlight: 1.15,
            parallaxDepth: 1.1,
            ambientOpacity: 1.15,
            colorSaturation: 1.25,
            atmosphericFade: 1.15,
            edgeFeathering: 1.15
        },
        softHorizon: {
            gradientStops: [
                { pos: 0.0, color: "#ffffff" },
                { pos: 0.35, color: "#d2d7df" },
                { pos: 0.7, color: "#adb5bd" },
                { pos: 1.0, color: "#495057" }
            ],
            baseGlowRadius: 1.6,
            peakGlowRadius: 0.5,
            crestBrightness: 0.6,
            bloomStrength: 0.7,
            glowFalloff: 1.5,
            primaryFrequency: 0.5,
            secondaryFrequency: 0.5,
            turbulenceComplexity: 0.4,
            motionSmoothness: 2.0,
            driftSpeed: 0.4,
            bassInfluence: 0.4,
            midInfluence: 0.5,
            highShimmer: 0.3,
            audioSmoothing: 1.6,
            peakSensitivity: 0.5,
            ribbonHeight: 0.85,
            ribbonWidth: 1.4,
            edgeSoftness: 1.6,
            layerSeparation: 1.4,
            crestSharpness: 0.5,
            layerCount: 4,
            backgroundHaze: 1.5,
            foregroundHighlight: 0.5,
            parallaxDepth: 0.7,
            ambientOpacity: 1.4,
            colorSaturation: 0.0,
            atmosphericFade: 1.5,
            edgeFeathering: 1.6
        }
    };

    let customAuroraPresets = {};
    try {
        const saved = localStorage.getItem('paraline_aurora_presets');
        if (saved) {
            const parsed = JSON.parse(saved);
            // Only accept plain objects; reject arrays, nulls, and non-objects.
            if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
                for (const [key, val] of Object.entries(parsed)) {
                    // Reject prototype-polluting or oversized names
                    if (!isSafePresetName(key)) continue;
                    // Validate and sanitize the profile shape
                    const clean = sanitizeAuroraPreset(val);
                    if (clean !== null) {
                        customAuroraPresets[key] = clean;
                    }
                }
            }
        }
    } catch(e) {}

    function toggleAdvancedControls(themeId) {
        const stdControls = document.getElementById('standard-advanced-controls');
        const auroraControls = document.getElementById('aurora-advanced-controls');
        if (stdControls && auroraControls) {
            if (themeId === 'auroraDrift') {
                stdControls.style.display = 'none';
                auroraControls.style.display = 'block';
                syncAuroraUI();
            } else {
                stdControls.style.display = 'block';
                auroraControls.style.display = 'none';
            }
        }
    }

    function dispatchAuroraAdvancedUpdate(patch) {
        if (!window.visualizerSettings) return;
        if (!cachedSettings.auroraDrift) {
            cachedSettings.auroraDrift = {};
        }
        Object.assign(cachedSettings.auroraDrift, patch);
        window.visualizerSettings.update({
            selectedTheme: 'auroraDrift',
            auroraDrift: cachedSettings.auroraDrift
        });
    }

    function syncAuroraUI() {
        const config = cachedSettings.auroraDrift || {};
        
        // 1. Sync sliders
        document.querySelectorAll('.aurora-adv-trigger').forEach(slider => {
            const key = slider.id.replace('adv-', '');
            if (config[key] !== undefined) {
                slider.value = config[key];
                
                const valLabel = document.getElementById(`val-${slider.id}`);
                if (valLabel) {
                    let val = parseFloat(config[key]);
                    valLabel.textContent = val.toFixed(slider.id === 'adv-layerCount' ? 0 : 2);
                }
            }
        });
        
        // 2. Render stops
        renderAuroraGradientEditor();
        
        // 3. Update active preset card styling
        document.querySelectorAll('.aurora-preset-card').forEach(card => {
            card.classList.remove('selected');
        });
        
        // Refresh custom preset dropdown items
        refreshAuroraPresetsDropdown();
    }

    function renderAuroraGradientEditor() {
        const previewBar = document.getElementById('aurora-gradient-preview-bar');
        const markersContainer = document.getElementById('aurora-stops-markers-container');
        if (!previewBar || !markersContainer) return;
        
        let stops = cachedSettings.auroraDrift?.gradientStops;
        if (!stops || !Array.isArray(stops) || stops.length < 2) {
            stops = [
                { pos: 0.0, color: "#00e5ff" },
                { pos: 0.35, color: "#0077ff" },
                { pos: 0.7, color: "#7f00ff" },
                { pos: 1.0, color: "#ff007f" }
            ];
        }
        
        stops = [...stops].sort((a, b) => a.pos - b.pos);
        
        const gradientCss = `linear-gradient(to right, ${stops.map(s => `${s.color} ${s.pos * 100}%`).join(', ')})`;
        previewBar.style.background = gradientCss;
        
        markersContainer.innerHTML = '';
        
        stops.forEach((stop, index) => {
            const marker = document.createElement('div');
            marker.className = 'aurora-stop-marker';
            marker.style.left = `calc(${stop.pos * 100}% - 8px)`;
            marker.style.background = stop.color;
            marker.style.pointerEvents = 'auto';
            marker.dataset.index = index;
            
            const colorPicker = document.createElement('input');
            colorPicker.type = 'color';
            colorPicker.className = 'aurora-stop-picker';
            colorPicker.value = stop.color;
            colorPicker.style.position = 'absolute';
            colorPicker.style.opacity = 0;
            colorPicker.style.width = '18px';
            colorPicker.style.height = '18px';
            colorPicker.style.cursor = 'pointer';
            colorPicker.style.top = '-2px';
            colorPicker.style.left = '-2px';
            
            colorPicker.addEventListener('input', (e) => {
                const newColor = e.target.value;
                stops[index].color = newColor;
                dispatchAuroraAdvancedUpdate({ gradientStops: stops });
                renderAuroraGradientEditor();
            });
            marker.appendChild(colorPicker);
            
            if (stops.length > 2) {
                const delBtn = document.createElement('div');
                delBtn.className = 'aurora-stop-delete';
                delBtn.innerHTML = '&times;';
                delBtn.title = 'Remove Stop';
                delBtn.addEventListener('click', (e) => {
                    e.stopPropagation();
                    const newStops = stops.filter((_, idx) => idx !== index);
                    dispatchAuroraAdvancedUpdate({ gradientStops: newStops });
                    renderAuroraGradientEditor();
                });
                marker.appendChild(delBtn);
            }
            
            let isDragging = false;
            marker.addEventListener('mousedown', (e) => {
                if (e.target.className === 'aurora-stop-delete') return;
                isDragging = true;
                e.preventDefault();
                
                const onMouseMove = (moveEvent) => {
                    if (!isDragging) return;
                    const rect = previewBar.getBoundingClientRect();
                    let newPos = (moveEvent.clientX - rect.left) / rect.width;
                    newPos = Math.max(0.0, Math.min(1.0, newPos));
                    
                    stops[index].pos = parseFloat(newPos.toFixed(3));
                    marker.style.left = `calc(${newPos * 100}% - 8px)`;
                    
                    const liveStops = [...stops].sort((a, b) => a.pos - b.pos);
                    previewBar.style.background = `linear-gradient(to right, ${liveStops.map(s => `${s.color} ${s.pos * 100}%`).join(', ')})`;
                };
                
                const onMouseUp = () => {
                    isDragging = false;
                    document.removeEventListener('mousemove', onMouseMove);
                    document.removeEventListener('mouseup', onMouseUp);
                    
                    const finalStops = [...stops].sort((a, b) => a.pos - b.pos);
                    dispatchAuroraAdvancedUpdate({ gradientStops: finalStops });
                    renderAuroraGradientEditor();
                };
                
                document.addEventListener('mousemove', onMouseMove);
                document.addEventListener('mouseup', onMouseUp);
            });
            
            markersContainer.appendChild(marker);
        });
    }

    function lerpHex(c1, c2, frac) {
        const hex = (c) => {
            const val = parseInt(c.replace('#', ''), 16);
            return [
                (val >> 16) & 0xff,
                (val >> 8) & 0xff,
                val & 0xff
            ];
        };
        const rgb1 = hex(c1);
        const rgb2 = hex(c2);
        const r = Math.round(rgb1[0] + (rgb2[0] - rgb1[0]) * frac);
        const g = Math.round(rgb1[1] + (rgb2[1] - rgb1[1]) * frac);
        const b = Math.round(rgb1[2] + (rgb2[2] - rgb1[2]) * frac);
        return "#" + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    }

    function interpolateHexColor(t, stops) {
        if (!stops || stops.length === 0) return "#ffffff";
        const sorted = [...stops].sort((a, b) => a.pos - b.pos);
        
        if (t <= sorted[0].pos) return sorted[0].color;
        if (t >= sorted[sorted.length - 1].pos) return sorted[sorted.length - 1].color;
        
        for (let i = 0; i < sorted.length - 1; i++) {
            const curr = sorted[i];
            const next = sorted[i + 1];
            if (t >= curr.pos && t <= next.pos) {
                const frac = (t - curr.pos) / (next.pos - curr.pos);
                return lerpHex(curr.color, next.color, frac);
            }
        }
        return "#ffffff";
    }

    function refreshAuroraPresetsDropdown() {
        const select = document.getElementById('aurora-custom-preset-select');
        if (!select) return;
        select.innerHTML = '<option value="" disabled selected>Saved Profiles...</option>';
        Object.keys(customAuroraPresets).forEach(name => {
            const opt = document.createElement('option');
            opt.value = name;
            opt.textContent = name;
            select.appendChild(opt);
        });
    }

    // Set up interactive stops additions on preview bar click
    const previewBar = document.getElementById('aurora-gradient-preview-bar');
    if (previewBar) {
        previewBar.addEventListener('click', (e) => {
            if (e.target !== previewBar) return;
            let stops = cachedSettings.auroraDrift?.gradientStops || [];
            if (stops.length >= 6) {
                showProfileStatus('aurora-status-msg', "Maximum 6 gradient stops allowed!", true);
                return;
            }
            
            const rect = previewBar.getBoundingClientRect();
            const clickPos = (e.clientX - rect.left) / rect.width;
            const clampedPos = Math.max(0.01, Math.min(0.99, clickPos));
            
            const color = interpolateHexColor(clampedPos, stops);
            const newStops = [...stops, { pos: parseFloat(clampedPos.toFixed(3)), color }];
            newStops.sort((a, b) => a.pos - b.pos);
            
            dispatchAuroraAdvancedUpdate({ gradientStops: newStops });
            renderAuroraGradientEditor();
        });
    }

    // Reset Palette Button
    const resetPaletteBtn = document.getElementById('btn-reset-aurora-palette');
    if (resetPaletteBtn) {
        resetPaletteBtn.addEventListener('click', () => {
            const defaultStops = [
                { pos: 0.0, color: "#00e5ff" },
                { pos: 0.35, color: "#0077ff" },
                { pos: 0.7, color: "#7f00ff" },
                { pos: 1.0, color: "#ff007f" }
            ];
            dispatchAuroraAdvancedUpdate({ gradientStops: defaultStops });
            renderAuroraGradientEditor();
        });
    }

    // Tab switcher events
    document.querySelectorAll('.aurora-tab-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.aurora-tab-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            
            document.querySelectorAll('.aurora-tab-content').forEach(content => {
                content.classList.remove('active-content');
            });
            
            const tabId = btn.dataset.tab;
            const targetContent = document.getElementById(`aurora-tab-${tabId}`);
            if (targetContent) {
                targetContent.classList.add('active-content');
            }
        });
    });

    // Sub-sliders inputs events
    document.querySelectorAll('.aurora-adv-trigger').forEach(slider => {
        slider.addEventListener('input', (e) => {
            const key = e.target.id.replace('adv-', '');
            let val = parseFloat(e.target.value);
            if (e.target.id === 'adv-layerCount') {
                val = Math.round(val);
            }
            
            const valLabel = document.getElementById(`val-${e.target.id}`);
            if (valLabel) {
                valLabel.textContent = val.toFixed(e.target.id === 'adv-layerCount' ? 0 : 2);
            }
            
            dispatchAuroraAdvancedUpdate({ [key]: val });
        });
    });

    // Preset cards events
    document.querySelectorAll('.aurora-preset-card').forEach(card => {
        card.addEventListener('click', () => {
            const presetKey = card.dataset.preset;
            const presetData = AURORA_PRESETS[presetKey];
            if (presetData) {
                dispatchAuroraAdvancedUpdate(presetData);
                syncAuroraUI();
                card.classList.add('selected');
            }
        });
    });

    // Save Preset button
    const btnSave = document.getElementById('btn-save-aurora-preset');
    const inputName = document.getElementById('aurora-preset-name-input');
    if (btnSave && inputName) {
        btnSave.addEventListener('click', () => {
            const name = inputName.value.trim();
            if (!name) {
                showProfileStatus('aurora-status-msg', "Please enter a profile name!", true);
                return;
            }
            if (!isSafePresetName(name)) {
                showProfileStatus('aurora-status-msg', "Profile name contains reserved characters. Please choose a different name.", true);
                return;
            }

            // Sanitize the current settings before persisting so only valid,
            // known fields are ever written to localStorage.
            const clean = sanitizeAuroraPreset({ ...cachedSettings.auroraDrift });
            if (!clean) {
                showProfileStatus('aurora-status-msg', "Could not save profile: current Aurora settings appear invalid.", true);
                return;
            }
            customAuroraPresets[name] = clean;

            try {
                localStorage.setItem('paraline_aurora_presets', JSON.stringify(customAuroraPresets));
            } catch(e) {}

            refreshAuroraPresetsDropdown();
            document.getElementById('aurora-custom-preset-select').value = name;
            inputName.value = '';
            showProfileStatus('aurora-status-msg', `✓ Engine profile "${name}" successfully saved!`);
        });
    }

    // Load Preset button
    const btnLoad = document.getElementById('btn-load-aurora-preset');
    const dropdownSelect = document.getElementById('aurora-custom-preset-select');
    if (btnLoad && dropdownSelect) {
        btnLoad.addEventListener('click', () => {
            const name = dropdownSelect.value;
            if (!name || !customAuroraPresets[name]) {
                showProfileStatus('aurora-status-msg', "Please select a valid saved profile first!", true);
                return;
            }
            
            const profileData = customAuroraPresets[name];
            dispatchAuroraAdvancedUpdate(profileData);
            syncAuroraUI();
            showProfileStatus('aurora-status-msg', `✓ Engine profile "${name}" successfully loaded!`);
        });
    }

    // Delete Preset button
    const btnDelete = document.getElementById('btn-delete-aurora-preset');
    if (btnDelete && dropdownSelect) {
        btnDelete.addEventListener('click', async () => {
            const name = dropdownSelect.value;
            if (!name || !customAuroraPresets[name]) {
                showProfileStatus('aurora-status-msg', "Please select a profile to delete!", true);
                return;
            }

            const ok = await showInlineConfirm(`Are you sure you want to delete profile "${name}"?`);
            if (ok) {
                delete customAuroraPresets[name];
                try {
                    localStorage.setItem('paraline_aurora_presets', JSON.stringify(customAuroraPresets));
                } catch(e) {}

                refreshAuroraPresetsDropdown();
                showProfileStatus('aurora-status-msg', `✓ Profile "${name}" successfully deleted!`);
            }
        });
    }

    // ============================================
    // REAL-TIME AUDIO DIAGNOSTICS & VU METER
    // ============================================
    let lastLevelReceivedAt = 0;
    let targetAudioLevel = 0;
    let displayedAudioLevel = 0;
    let peakAudioLevel = 0;
    let peakHoldTimer = 0;
    let bridgeStatus = { mode: 'helper', reason: 'Connecting to hardware...' };
    let isAppPaused = false;
    // Meter loop state: it only runs while the window is visible and the meter
    // still has something to animate; new audio levels restart it.
    const METER_IDLE_LEVEL = 0.005;
    let meterFrameId = null;
    let lastMeterPct = -1;
    let lastMeterPeakPct = -1;

    function scheduleAudioMeter() {
        if (meterFrameId !== null || document.hidden) return;
        meterFrameId = requestAnimationFrame(audioMeterLoop);
    }

    // DOM references for Sidebar Live Audio Dock
    const sidebarAudioDot = document.getElementById('sidebar-audio-dot');
    const sidebarAudioTitle = document.getElementById('sidebar-audio-title');
    const sidebarAudioPct = document.getElementById('sidebar-audio-pct');
    const sidebarAudioBarFill = document.getElementById('sidebar-audio-bar-fill');
    const sidebarAudioBarPeak = document.getElementById('sidebar-audio-bar-peak');

    function updateAudioStatusUI(status) {
        if (!status) return;
        const mode = status.mode || 'simulated';

        if (isAppPaused) {
            if (sidebarAudioDot) {
                sidebarAudioDot.className = 'status-indicator-dot paused';
            }
            if (sidebarAudioTitle) {
                sidebarAudioTitle.textContent = 'Paused';
            }
        } else if (mode === 'helper') {
            if (sidebarAudioDot) {
                sidebarAudioDot.className = 'status-indicator-dot live';
            }
            if (sidebarAudioTitle) {
                sidebarAudioTitle.textContent = 'Capture: Live';
            }
        } else if (mode === 'simulated') {
            if (sidebarAudioDot) {
                sidebarAudioDot.className = 'status-indicator-dot simulated';
            }
            if (sidebarAudioTitle) {
                sidebarAudioTitle.textContent = 'Fallback';
            }
        } else if (mode === 'reconnecting') {
            if (sidebarAudioDot) {
                sidebarAudioDot.className = 'status-indicator-dot simulated';
            }
            if (sidebarAudioTitle) {
                sidebarAudioTitle.textContent = 'Reconnecting...';
            }
        } else {
            if (sidebarAudioDot) {
                sidebarAudioDot.className = 'status-indicator-dot error';
            }
            if (sidebarAudioTitle) {
                sidebarAudioTitle.textContent = 'Capture Error';
            }
        }
    }

    function handleIncomingAudioLevel(payload) {
        if (!payload || typeof payload !== 'object') return;
        lastLevelReceivedAt = Date.now();

        // If actively receiving audio frames from the native helper, self-heal live status
        if (payload.source === 'helper' && bridgeStatus.mode !== 'helper') {
            bridgeStatus = { mode: 'helper', reason: 'C# helper process connected.' };
            updateAudioStatusUI(bridgeStatus);
        }

        if (typeof payload.isPaused === 'boolean' && payload.isPaused !== isAppPaused) {
            isAppPaused = payload.isPaused;
            updateAudioStatusUI(bridgeStatus);
        }

        const rawVal = Number(payload.value);
        if (!isNaN(rawVal)) {
            // Apply perceptual scaling so normal music levels are clearly visible on the meter
            targetAudioLevel = Math.max(0, Math.min(1, Math.pow(Math.max(0, rawVal), 0.72) * 1.25));
        }

        scheduleAudioMeter();
    }

    function audioMeterLoop() {
        meterFrameId = null;
        const now = Date.now();
        // If stream went silent or stopped sending for > 1000ms, pull target to 0
        if (now - lastLevelReceivedAt > 1000) {
            targetAudioLevel = 0;
        }

        // Smooth physics response
        displayedAudioLevel += (targetAudioLevel - displayedAudioLevel) * 0.38;
        if (displayedAudioLevel < 0.002) displayedAudioLevel = 0;

        // Peak Hold logic with decay
        if (displayedAudioLevel >= peakAudioLevel) {
            peakAudioLevel = displayedAudioLevel;
            peakHoldTimer = now + 500; // Hold peak for 500ms
        } else if (now > peakHoldTimer) {
            peakAudioLevel = Math.max(displayedAudioLevel, peakAudioLevel - 0.018);
        }

        const pct = Math.min(100, Math.round(displayedAudioLevel * 100));
        const peakPct = Math.min(100, Math.round(peakAudioLevel * 100));

        // Update Sidebar Mini Meter (only when the rounded values change)
        if (pct !== lastMeterPct) {
            lastMeterPct = pct;
            if (sidebarAudioPct) sidebarAudioPct.textContent = `${pct}%`;
            if (sidebarAudioBarFill) sidebarAudioBarFill.style.width = `${pct}%`;
        }
        if (peakPct !== lastMeterPeakPct) {
            lastMeterPeakPct = peakPct;
            if (sidebarAudioBarPeak) sidebarAudioBarPeak.style.left = `${peakPct}%`;
        }

        // Settled at silence: stop until a new level arrives.
        const settled = displayedAudioLevel < METER_IDLE_LEVEL &&
            peakAudioLevel < METER_IDLE_LEVEL &&
            targetAudioLevel < METER_IDLE_LEVEL;
        if (!settled) {
            scheduleAudioMeter();
        }
    }

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            if (meterFrameId !== null) {
                cancelAnimationFrame(meterFrameId);
                meterFrameId = null;
            }
        } else {
            scheduleAudioMeter();
        }
    });

    // Connect AudioBridge handlers
    if (window.audioBridge) {
        if (typeof window.audioBridge.getStatus === 'function') {
            window.audioBridge.getStatus().then(status => {
                if (status) {
                    bridgeStatus = status;
                    updateAudioStatusUI(bridgeStatus);
                }
            }).catch(() => {});
        }

        if (typeof window.audioBridge.onStatus === 'function') {
            window.audioBridge.onStatus(status => {
                if (status) {
                    bridgeStatus = status;
                    updateAudioStatusUI(bridgeStatus);
                }
            });
        }

        if (typeof window.audioBridge.onLevel === 'function') {
            window.audioBridge.onLevel(handleIncomingAudioLevel);
        }
    }

    // Start Realtime Meter Loop
    scheduleAudioMeter();
});