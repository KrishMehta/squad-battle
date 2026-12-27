import assert from 'node:assert/strict';

export const frames = (page, count = 2) => page.evaluate(n => new Promise(resolve => {
  const step = () => --n > 0 ? requestAnimationFrame(step) : resolve();
  requestAnimationFrame(step);
}), count);

// Expose a standard controller only at the browser boundary. The game's normal
// animation loop must poll both the press and release before another press.
export async function gamepad(page) {
  await page.addInitScript(() => {
    let pad;
    window.connectPad = (buttons, axes) => {
      pad = buttons && {
        index: 0, id: 'Standard controller', mapping: 'standard', connected: true, axes,
        timestamp: performance.now(),
        buttons: Array.from({ length: 17 }, (_, i) => ({
          pressed: buttons.includes(i), touched: buttons.includes(i), value: Number(buttons.includes(i))
        }))
      };
    };
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
  });
  const hold = async (buttons = [], axes = [0, 0, 0, 0]) => {
    await page.evaluate(args => window.connectPad(...args), [buttons, axes]);
    await frames(page);
  };
  const tap = async i => { await hold([i]); await hold(); };
  const select = async (target, root = '#menu') => {
    const selector = root + ' [data-key="' + target + '"]';
    await page.locator(selector).waitFor();
    for (let i = 0; i < 45; i++) {
      const reached = await page.locator(selector).evaluate(node => document.activeElement === node);
      if (reached) return tap(0);
      await tap(13);
    }
    throw Error('Controller could not reach ' + selector);
  };
  return { hold, tap, select };
}

// Recreate the space left by a landscape phone's tab bar and safe area.
export const shortScreen = { width: 874, height: 292 };
export const shortInsets = '#game { --left: 62px; --right: 62px; --top: 11px; --bottom: 21px; }';

export async function checkShortScreen(page, panel) {
  const viewport = page.viewportSize();
  const insets = await page.addStyleTag({ content: shortInsets });
  try {
    await page.setViewportSize(shortScreen);
    await frames(page, 4);
    const buttons = page.locator(panel + ' button');
    assert.ok(await buttons.count(), 'Missing buttons on ' + panel);
    const clipped = await buttons.evaluateAll(items => items.filter(button => {
      const { x, y, width, height } = button.getBoundingClientRect();
      return !button.contains(document.elementFromPoint(x + width / 2, y + height / 2));
    }).map(button => button.dataset.key));
    assert.deepEqual(clipped, [], 'Clipped controls on ' + panel);
  } finally {
    await insets.evaluate(el => el.remove());
    await page.setViewportSize(viewport);
    await frames(page, 3);
  }
}

export async function touchPoint(page, name) {
  const button = page.locator('#touch [data-hold="' + name + '"]');
  await button.waitFor();
  return button.evaluate(el => {
    const r = el.getBoundingClientRect();
    const x = r.x + r.width / 2, y = r.y + r.height / 2;
    if (!el.contains(document.elementFromPoint(x, y))) throw Error('Covered touch control ' + el.dataset.hold);
    return { x, y, size: r.width };
  });
}

export async function checkTouch(page, cdp, action, skip = false) {
  const stick = await touchPoint(page, 'stick');
  const button = await touchPoint(page, action);
  const { width, height } = page.viewportSize();
  const points = [
    { x: stick.x, y: stick.y, id: 1 },
    { x: button.x, y: button.y, id: 2 },
    { x: width * 0.53, y: height * 0.53, id: 3 }
  ];
  if (skip) {
    const { x, y } = await touchPoint(page, 'skip');
    points.push({ x, y, id: 4 });
  }
  const dispatch = type => cdp.send('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : points
  });
  await dispatch('touchStart');
  try {
    points[0].x += stick.size * 0.27;
    points[0].y -= stick.size * 0.16;
    points[2].x += 42;
    points[2].y -= 13;
    await dispatch('touchMove');
    await frames(page, 4);
    if (skip) await page.locator('#touch [data-hold="skip"]').waitFor({ state: 'hidden' });
    assert.equal(await page.locator('#touch [data-held]:visible').count(), 2, 'Stick and ' + action + ' must hold together');
    const offset = await page.evaluate(() => document.documentElement.style.getPropertyValue('--stick'));
    assert.ok(offset && offset !== '0px,0px', 'Touch movement did not move the stick');
  } catch (err) {
    await dispatch('touchEnd');
    throw err;
  }
  return async () => {
    await dispatch('touchEnd');
    await frames(page);
    assert.equal(await page.locator('#touch [data-held]').count(), 0);
    assert.equal(await page.evaluate(() => document.documentElement.style.getPropertyValue('--stick')), '0px,0px');
  };
}
