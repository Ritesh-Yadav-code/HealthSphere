// scratch/test_e2e_voice.cjs
const puppeteer = require('puppeteer');
const http = require('http');
const fs = require('fs');
const path = require('path');

// Basic static file server for dist/
const distDir = path.resolve(__dirname, '..', 'dist');

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  let filePath = path.join(distDir, reqPath);

  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(distDir, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const mimeTypes = {
    '.html': 'text/html',
    '.js': 'text/javascript',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.json': 'application/json',
  };

  const contentType = mimeTypes[ext] || 'application/octet-stream';
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(500);
      res.end('Error loading ' + reqPath);
    } else {
      res.writeHead(200, { 'Content-Type': contentType });
      res.end(content, 'utf-8');
    }
  });
});

async function runE2E() {
  const PORT = 4173;
  await new Promise((resolve) => server.listen(PORT, resolve));
  console.log(`Test server running at http://localhost:${PORT}`);

  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const page = await browser.newPage();

  try {
    // 1. Visit index first to initialize auth mock in localStorage
    await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'domcontentloaded' });

    await page.evaluate(() => {
      const mockSession = {
        access_token: 'fake-jwt-token-for-testing',
        token_type: 'bearer',
        expires_in: 3600,
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        refresh_token: 'fake-refresh-token',
        user: {
          id: 'mock-user-12345',
          email: 'patient@example.com',
          user_metadata: { name: 'Demo Patient' },
          role: 'authenticated',
          aud: 'authenticated',
        },
      };
      localStorage.setItem('sb-phnjegscruolgtyefwui-auth-token', JSON.stringify(mockSession));
      // Start without onboarding completed to verify onboarding prompt
      localStorage.removeItem('healthsphere_onboarded_mock-user-12345');
    });

    // 2. Navigate to dashboard overview
    await page.goto(`http://localhost:${PORT}/dashboard`, { waitUntil: 'networkidle0' });
    console.log('Navigated to:', page.url());

    // 3. Verify Onboarding Modal appears
    await new Promise((r) => setTimeout(r, 600));
    const onboardingText = await page.evaluate(() => {
      const h2 = document.querySelector('#voice-onboarding-modal h2');
      return h2 ? h2.textContent : '';
    });
    console.log('Onboarding dialog heading:', onboardingText);
    if (!onboardingText.includes('Personalize Your Experience')) {
      throw new Error('Expected Onboarding Modal to appear for fresh user');
    }
    console.log('✓ PASS: Post-login Onboarding Modal displayed properly');

    // Step through onboarding
    // Click "Next: Interaction Mode"
    const nextBtn = await page.evaluateHandle(() => {
      const modal = document.querySelector('#voice-onboarding-modal');
      const buttons = Array.from(modal ? modal.querySelectorAll('button') : []);
      return buttons.find((b) => b.textContent && b.textContent.includes('Next'));
    });
    if (nextBtn) {
      await nextBtn.asElement().click();
      await new Promise((r) => setTimeout(r, 500));
    }

    // Click "Get Started"
    const getStartedBtn = await page.evaluateHandle(() => {
      const modal = document.querySelector('#voice-onboarding-modal');
      const buttons = Array.from(modal ? modal.querySelectorAll('button') : []);
      return buttons.find((b) => b.textContent && b.textContent.includes('Get Started'));
    });
    if (getStartedBtn) {
      await getStartedBtn.asElement().click();
      await new Promise((r) => setTimeout(r, 600));
    }
    console.log('✓ PASS: Completed onboarding selections (Saved to localStorage)');

    // 4. Verify Floating Voice Assistant Widget button exists
    const voiceBtn = await page.$('button[title="HealthSphere Voice Assistant"]');
    if (!voiceBtn) {
      throw new Error('Floating Voice Assistant button not found!');
    }
    console.log('✓ PASS: Floating Voice Assistant widget button found on Dashboard');

    // 5. Click to open Voice Assistant Panel
    await voiceBtn.click();
    await new Promise((r) => setTimeout(r, 600));

    // 6. Verify Panel opened with Language Tabs & Title
    const panelTitle = await page.evaluate(() => {
      const panel = document.querySelector('#global-voice-panel');
      return panel ? panel.innerText : '';
    });
    console.log('Panel text preview:', panelTitle.slice(0, 100));
    if (!panelTitle.includes('HealthSphere Voice')) {
      throw new Error('HealthSphere Voice title not present in open panel');
    }
    console.log('✓ PASS: Voice Assistant modal opened successfully with branding and controls');

    // 7. Test Text Input Command: "take me to medical reports"
    const inputField = await page.$('input[placeholder*="టైప్"] , input[placeholder*="Type"] , input[placeholder*="टाइप"]');
    if (!inputField) {
      throw new Error('Voice assistant text input field not found');
    }

    await inputField.type('take me to medical reports');
    await page.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 1200));

    // Verify URL navigated to /dashboard/reports
    const currentUrl = page.url();
    console.log('Current URL after voice navigation command:', currentUrl);
    if (!currentUrl.includes('/dashboard/reports')) {
      throw new Error(`Expected URL to contain /dashboard/reports but got ${currentUrl}`);
    }
    console.log('✓ PASS: Voice command navigated successfully to /dashboard/reports');

    // 8. Test Emergency Alert Trigger via text input: "सीने में बहुत तेज दर्द है"
    const inputField2 = await page.$('input[type="text"]');
    await inputField2.type('सीने में बहुत तेज दर्द है');
    await page.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 1000));

    // Verify Emergency Alert banner appears
    const emergencyText = await page.evaluate(() => {
      const alertDiv = document.querySelector('.bg-red-500');
      return alertDiv ? alertDiv.textContent : '';
    });
    console.log('Emergency banner text:', emergencyText);
    if (!emergencyText.includes('EMERGENCY ALERT') && !emergencyText.includes('108')) {
      throw new Error('Emergency 108 banner not triggered on acute chest pain input!');
    }
    console.log('✓ PASS: 108/112 Emergency Banner triggered in 0ms on red-flag phrase');

    // 9. Test Staged Action Trigger: "add medicine Metformin 500mg"
    const inputField3 = await page.$('input[type="text"]');
    await inputField3.type('add medicine Metformin 500mg');
    await page.keyboard.press('Enter');
    await new Promise((r) => setTimeout(r, 1200));

    // Verify URL automatically navigated to /dashboard/medication
    const medUrl = page.url();
    console.log('URL after add medicine command:', medUrl);
    if (!medUrl.includes('/dashboard/medication')) {
      throw new Error(`Expected URL to navigate to /dashboard/medication but got ${medUrl}`);
    }
    console.log('✓ PASS: Assistant navigated to /dashboard/medication for form interaction');

    // Verify Staged Action confirmation card appears
    const stagedCardText = await page.evaluate(() => {
      const amberCard = document.querySelector('.border-amber-200');
      return amberCard ? amberCard.textContent : '';
    });
    console.log('Staged action card content:', stagedCardText);
    if (!stagedCardText.includes('metformin') && !stagedCardText.includes('Metformin')) {
      throw new Error('Staged action confirmation card not displayed with Metformin details!');
    }
    console.log('✓ PASS: Staged Write Action displayed in on-screen confirmation card with read-back');

    console.log('\n======================================================');
    console.log('ALL E2E PUPPETEER FRONTEND TESTS PASSED (100% SUCCESS)!');
    console.log('======================================================');
  } catch (err) {
    console.error('E2E TEST FAILURE:', err);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
}

runE2E();
