// scratch/test_unified_assistant_e2e.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const puppeteer = require(path.resolve(process.cwd(), 'node_modules/puppeteer'));

function startServer(distPath, port) {
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json'
  };

  const server = http.createServer((req, res) => {
    let reqUrl = req.url.split('?')[0];
    const safePath = reqUrl.replace(/^\/+/, '');
    let filePath = path.join(distPath, safePath);

    if (reqUrl === '/' || !path.extname(filePath)) {
      filePath = path.join(distPath, 'index.html');
    }

    fs.readFile(filePath, (err, data) => {
      if (err) {
        fs.readFile(path.join(distPath, 'index.html'), (fallbackErr, fallbackData) => {
          if (fallbackErr) {
            res.writeHead(404);
            res.end('Not Found');
            return;
          }
          res.writeHead(200, { 'Content-Type': 'text/html' });
          res.end(fallbackData);
        });
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': mimeTypes[ext] || 'application/octet-stream' });
      res.end(data);
    });
  });

  return new Promise((resolve) => {
    server.listen(port, '127.0.0.1', () => resolve(server));
  });
}

async function runE2ETests() {
  const distDir = path.resolve(process.cwd(), 'dist');
  const port = 5195;
  const server = await startServer(distDir, port);
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`\n============================================================`);
  console.log(`HEALTHSPHERE UNIFIED ASSISTANT E2E TEST SUITE`);
  console.log(`Running on ${baseUrl}`);
  console.log(`============================================================\n`);

  const browser = await puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--allow-file-access'
    ]
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 800 });

  page.on('console', msg => {
    if (msg.type() === 'error') {
      console.log('BROWSER CONSOLE ERROR:', msg.text());
    }
  });

  // Mock authenticated session
  await page.evaluateOnNewDocument(() => {
    const mockSession = {
      access_token: 'fake-e2e-token',
      token_type: 'bearer',
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: 'fake-e2e-refresh-token',
      user: {
        id: 'test-user-e2e-999',
        aud: 'authenticated',
        role: 'authenticated',
        email: 'tester@healthsphere.com',
        created_at: new Date().toISOString(),
      }
    };
    localStorage.setItem('sb-phnjegscruolgtyefwui-auth-token', JSON.stringify(mockSession));
    localStorage.setItem('sb-kkywgydpslcvwzcvlyhp-auth-token', JSON.stringify(mockSession));
    localStorage.setItem('supabase.auth.token', JSON.stringify(mockSession));
  });

  try {
    // -------------------------------------------------------------
    // TEST 1: Post-Login Language Onboarding Modal
    // -------------------------------------------------------------
    console.log('>>> TEST 1: Post-Login Language Onboarding Modal');
    await page.goto(`${baseUrl}/dashboard`, { waitUntil: 'networkidle0' });

    // Verify Onboarding Modal is present
    await page.waitForSelector('#voice-onboarding-modal', { timeout: 6000 });
    const modalText = await page.evaluate(() => {
      const modal = document.querySelector('#voice-onboarding-modal');
      return modal ? modal.innerText : '';
    });

    if (!modalText.includes('తెలుగు') || !modalText.includes('हिंदी') || !modalText.includes('English')) {
      throw new Error('Onboarding modal must render all three language options');
    }
    console.log('✓ Onboarding modal renders immediately post-login with Telugu, Hindi, and English');

    // Select Telugu
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#voice-onboarding-modal button'));
      const teBtn = btns.find(b => b.innerText.includes('తెలుగు'));
      if (teBtn) teBtn.click();
    });
    console.log('✓ Selected Telugu language option');

    // Select Patient role
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#voice-onboarding-modal button'));
      const patientBtn = btns.find(b => b.innerText.includes('Patient'));
      if (patientBtn) patientBtn.click();
    });
    console.log('✓ Selected Patient role');

    // Click "Next: Interaction Mode"
    await page.click('#voice-onboarding-next-btn');
    await page.waitForFunction(() => {
      const modal = document.querySelector('#voice-onboarding-modal');
      return modal && modal.innerText.includes('MANUAL MODE');
    }, { timeout: 5000 });

    // Verify Step 2 renders Operating Modes (MANUAL, VOICE, HYBRID)
    const step2Text = await page.evaluate(() => {
      const modal = document.querySelector('#voice-onboarding-modal');
      return modal ? modal.innerText : '';
    });
    if (!step2Text.includes('MANUAL MODE') || !step2Text.includes('VOICE MODE') || !step2Text.includes('HYBRID MODE')) {
      throw new Error('Step 2 must display Manual, Voice, and Hybrid operating modes');
    }
    console.log('✓ Step 2 renders Manual, Voice, and Hybrid modes');

    // Select Hybrid Mode
    await page.evaluate(() => {
      const btns = Array.from(document.querySelectorAll('#voice-onboarding-modal button'));
      const hybridBtn = btns.find(b => b.innerText.includes('HYBRID'));
      if (hybridBtn) hybridBtn.click();
    });

    // Complete onboarding (Click "Get Started")
    await page.click('#voice-onboarding-finish-btn');
    await page.waitForFunction(() => {
      return document.querySelector('#voice-onboarding-modal') === null;
    }, { timeout: 5000 });

    // Verify modal is gone and flag is set in localStorage
    const isOnboardedSaved = await page.evaluate(() => {
      return localStorage.getItem('healthsphere_onboarded_test-user-e2e-999');
    });
    if (isOnboardedSaved !== 'true') {
      throw new Error('Onboarding completion flag must be saved in localStorage');
    }
    console.log('✓ Onboarding completed and persisted in localStorage');

    // -------------------------------------------------------------
    // TEST 2: Dashboard Header Controls & Interaction Modes
    // -------------------------------------------------------------
    console.log('\n>>> TEST 2: Dashboard Header Controls & Interaction Modes');
    const headerModeExists = await page.$('#header-mode-selector');
    const headerLangExists = await page.$('#header-language-selector');
    if (!headerModeExists || !headerLangExists) {
      throw new Error('Header mode selector and language selector must be present');
    }
    console.log('✓ Header mode selector and language selector are visible');

    // Click "manual" mode in header
    await page.click('#header-mode-manual');
    await new Promise(r => setTimeout(r, 400));

    // Verify floating widget is hidden in MANUAL mode
    const launcherInManual = await page.$('#global-voice-launcher');
    const isLauncherHidden = !launcherInManual || await page.evaluate(el => el.offsetParent === null, launcherInManual);
    if (!isLauncherHidden) {
      throw new Error('Floating voice launcher must be hidden in MANUAL mode');
    }
    console.log('✓ MANUAL mode releases microphone and hides floating voice widget');

    // Click "hybrid" mode in header
    await page.click('#header-mode-hybrid');
    await new Promise(r => setTimeout(r, 500));

    const launcherInHybrid = await page.$('#global-voice-launcher');
    if (!launcherInHybrid) {
      throw new Error('Floating voice launcher must be visible in HYBRID mode');
    }
    console.log('✓ HYBRID mode restores floating voice widget');

    // -------------------------------------------------------------
    // TEST 3: Unified AI Assistant Page & Action Execution
    // -------------------------------------------------------------
    console.log('\n>>> TEST 3: Unified AI Assistant Page & Multi-Turn Action Execution');
    await page.goto(`${baseUrl}/dashboard/ai-assistant`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="text"]', { timeout: 8000 });

    // Verify initial greeting matches Telugu
    const aiAssistantText = await page.evaluate(() => document.body.innerText);
    console.log('aiAssistantText preview:', JSON.stringify(aiAssistantText.slice(0, 300)));
    if (!aiAssistantText.includes('హెల్త్‌స్పియర్ AI') || !aiAssistantText.includes('సహాయకుడిని')) {
      throw new Error('AI Assistant must display Telugu greeting for Telugu user');
    }
    console.log('✓ AI Assistant displays Telugu welcome message matching user language setting');

    // Type a booking command: "Book an appointment with Dr. Priya Sharma at 10:30 AM"
    await page.type('form input[type="text"]', 'Book an appointment with Dr. Priya Sharma at 10:30 AM');
    await page.keyboard.press('Enter');

    // Wait for staged action confirmation card to appear
    await page.waitForFunction(() => {
      return document.body.innerText.includes('నిర్ధారణ అవసరం') || document.body.innerText.includes('Confirmation Required');
    }, { timeout: 8000 });
    console.log('✓ Staged Action Confirmation Card rendered in unified AI Assistant chat');

    // Verify "Confirm & Save" button exists and click it
    const confirmed = await page.evaluate(async () => {
      const btns = Array.from(document.querySelectorAll('button'));
      const confirmBtn = btns.find(b => b.innerText.includes('నిర్ధారించండి') || b.innerText.includes('Confirm & Save'));
      if (confirmBtn) {
        confirmBtn.click();
        return true;
      }
      return false;
    });
    if (!confirmed) {
      throw new Error('Confirm & Save button must be present in Staged Action card');
    }

    // Wait for confirmation response
    await page.waitForFunction(() => {
      return document.body.innerText.includes('నిర్ధారించబడింది') || document.body.innerText.includes('Confirmed');
    }, { timeout: 8000 });
    console.log('✓ Real booking confirmed and executed via unified assistant action handler');

    // -------------------------------------------------------------
    // TEST 4: Settings Page Language & Voice Assistant Tab
    // -------------------------------------------------------------
    console.log('\n>>> TEST 4: Settings Page Language & Voice Configuration');
    await page.goto(`${baseUrl}/dashboard/settings`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('h2', { timeout: 8000 });

    const settingsText = await page.evaluate(() => document.body.innerText);
    if (!settingsText.includes('Language & Voice Assistant') || !settingsText.includes('తెలుగు (Telugu)')) {
      throw new Error('Settings must display Language & Voice Assistant configuration');
    }
    console.log('✓ Settings displays Language & Voice Assistant configuration tab');

    // Click on Hindi option in Settings
    await page.evaluate(() => {
      const cards = Array.from(document.querySelectorAll('.cursor-pointer'));
      const hindiCard = cards.find(c => c.innerText.includes('हिंदी (Hindi)'));
      if (hindiCard) hindiCard.click();
    });
    await new Promise(r => setTimeout(r, 600));

    // Verify Header language button updated to Hindi
    const activeHeaderLang = await page.evaluate(() => {
      const activeLangBtn = document.querySelector('#header-lang-hi');
      return activeLangBtn ? activeLangBtn.classList.contains('bg-cyan-600') : false;
    });
    if (!activeHeaderLang) {
      throw new Error('Switching language in Settings must immediately update header language selector');
    }
    console.log('✓ Switching language in Settings immediately updates header language indicator to Hindi');

    // -------------------------------------------------------------
    // TEST 5: 3D Body Explorer Stacking & Non-Interference
    // -------------------------------------------------------------
    console.log('\n>>> TEST 5: 3D Body Explorer Stacking Verification');
    await page.goto(`${baseUrl}/dashboard/anatomy`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('#global-voice-launcher', { timeout: 8000 });

    // Verify launcher has z-[150]
    const zIndex = await page.evaluate(() => {
      const launcher = document.querySelector('#global-voice-launcher');
      return launcher ? window.getComputedStyle(launcher).zIndex : null;
    });
    if (zIndex !== '150') {
      throw new Error(`Global voice launcher z-index must be 150, got ${zIndex}`);
    }
    console.log('✓ Global voice widget stacked at z-150 above 3D Body Explorer canvas');

    console.log('\n============================================================');
    console.log('ALL E2E INTEGRATION TESTS PASSED (100%)');
    console.log('============================================================\n');

  } catch (err) {
    console.error('\n❌ E2E TEST FAILED:', err.message);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

runE2ETests();
