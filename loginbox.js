/* 공통 로그인 상자: 구글 로그인 + 이메일 로그인·회원가입·비밀번호 찾기.
   로그인을 함께 쓰는 모든 사이트(신문읽기, 매일영어, 매일일본어, 매일수학, 사회, 한자, 스쿨버스, 학원 출결, 종목 시그널보드)에 같은 파일이 들어 있어요.
   고칠 때는 모든 저장소에 똑같이 복사해 주세요. 사이트마다 다른 것은 옵션으로만 넘겨요.
   loginBox(칸, { auth, redirect, color, open, note, done })  auth: () => sb.auth, redirect: Supabase Redirect URLs 에 등록한 주소,
   open: 카카오톡에서 바깥 브라우저로 열 주소, done: 로그인한 뒤 할 일 */
const loginBox = (() => {
  const FLAG = 'login-recover', UA = navigator.userAgent, q = new URLSearchParams(location.search);
  const flag = v => { try { if (v === undefined) return +localStorage.getItem(FLAG) || 0; v ? localStorage.setItem(FLAG, Date.now()) : localStorage.removeItem(FLAG); } catch (e) { /* 비공개 창 */ } return 0; };
  const CSS = `.lbx{display:grid;gap:10px;width:100%;max-width:380px;margin:12px auto 0;text-align:left;font-size:16px;line-height:1.5}
.lbx *{box-sizing:border-box}.lbx form{display:grid;gap:10px;margin:0;padding:0;border:0;background:none;width:auto;max-width:none;box-shadow:none}
.lbx button.lb{display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:48px;margin:0;padding:10px 14px;border-radius:10px;border:1px solid var(--lb);background:var(--lb);color:#fff;font:inherit;font-weight:700;cursor:pointer}
.lbx button.lb.g{background:#fff;color:#1f1f1f;border-color:#8a8f98}.lbx button.lb:disabled{opacity:.55;cursor:default}
.lbx .lb-or{display:flex;align-items:center;gap:10px;margin:2px 0;font-size:14px;opacity:.75}.lbx .lb-or::before,.lbx .lb-or::after{content:"";flex:1;border-top:1px solid currentColor;opacity:.4}
.lbx label{display:grid;gap:4px;margin:0;font-size:14px;font-weight:600;color:inherit}
.lbx input{width:100%;min-height:48px;margin:0;padding:10px 12px;border:1px solid #8a8f98;border-radius:10px;background:#fff;color:#1f1f1f;font:inherit;font-size:16px;font-weight:400}
.lbx .lb-links{display:flex;justify-content:space-between;gap:8px}.lbx button.lb-t{width:auto;min-height:44px;margin:0;padding:6px 2px;border:0;background:none;color:inherit;font:inherit;font-size:15px;text-decoration:underline;text-underline-offset:3px;cursor:pointer}
.lbx .lb-msg{margin:0;font-size:15px;font-weight:600}.lbx .lb-msg:empty{display:none}.lbx h2{margin:0;font-size:19px}
.lbx button:focus-visible,.lbx input:focus-visible{outline:3px solid var(--lb);outline-offset:2px}`;
  const G = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.2-3.100-.4-4.600H24v9h12.900c-.6 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.800 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600a14.500 14.500 0 0 1 0-9.200l-8-6.200a24 24 0 0 0 0 21.600l8-6.200z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.500-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>';
  const KO = [[/invalid login/i, '이메일이나 비밀번호가 맞지 않아요. 구글로 가입했다면 구글로 로그인해 주세요.'], [/not confirmed/i, '메일로 보낸 확인 링크를 먼저 눌러 주세요.'],
    [/already (registered|exists)/i, '이미 가입된 이메일이에요. 로그인해 주세요.'], [/rate limit|too many|security purposes/i, '너무 자주 시도했어요. 잠시 뒤에 다시 해 주세요.'],
    [/different from the old/i, '지금 쓰는 비밀번호와 다르게 정해 주세요.'], [/password should|weak/i, '비밀번호가 너무 짧거나 쉬워요. 8자 이상으로 정해 주세요.'], [/email/i, '이메일 주소를 다시 확인해 주세요.']];
  const ko = e => (/[가-힣]/.test(e && e.message) ? e.message : (KO.find(([re]) => re.test(e && e.message)) || [0, '지금은 연결이 안 돼요. 잠시 뒤에 다시 해 주세요.'])[1]);
  const ok = r => { if (r.error) throw r.error; return r.data; };
  const PW = (id, label, auto, min) => `<label>${label}<input type="password" name="${id}" autocomplete="${auto}" required maxlength="72"${min ? ' minlength="8"' : ''}></label>`;
  let mail = '';

  function frame(el, o, html) {
    if (!document.getElementById('lbx-css')) { const s = document.createElement('style'); s.id = 'lbx-css'; s.textContent = CSS; document.head.append(s); }
    el.innerHTML = `<div class="lbx">${html}<p class="lb-msg" role="alert"></p></div>`;
    const box = el.firstElementChild; box.style.setProperty('--lb', o.color || '#2457d6');
    const say = t => { box.querySelector('.lb-msg').textContent = t || ''; };
    const run = (b, f) => async e => { e.preventDefault(); e.stopPropagation(); if (b.disabled) return; b.disabled = true; say(''); try { await f(); } catch (err) { say(ko(err)); } b.disabled = false; };
    return { box, say, run };
  }

  function box(el, o, mode = 'in', note = o.note || '') {
    const T = { in: '로그인', up: '회원가입', find: '비밀번호 찾기' };
    const { box: b, say, run } = frame(el, o, `${mode === 'in' ? '' : `<h2>${T[mode]}</h2>`}
      ${mode === 'find' ? '<p style="margin:0">가입한 이메일로 새 비밀번호를 정하는 링크를 보내 드려요. 링크는 이 기기에서 열어 주세요.</p>' : `<button type="button" class="lb g">${G}구글로 ${mode === 'up' ? '가입하기' : '로그인'}</button><div class="lb-or">또는 이메일로</div>`}
      <form><label>이메일<input type="email" name="email" autocomplete="email" required></label>${mode === 'in' ? PW('pw', '비밀번호', 'current-password') : mode === 'up' ? PW('pw', '비밀번호 (8자 이상)', 'new-password', 1) + PW('pw2', '비밀번호 한 번 더', 'new-password', 1) : ''}
      <button class="lb">${{ in: '이메일로 로그인', up: '가입하기', find: '메일 받기' }[mode]}</button></form>
      <div class="lb-links">${mode === 'in' ? '<button type="button" class="lb-t" data-m="up">회원가입</button><button type="button" class="lb-t" data-m="find">비밀번호 찾기</button>' : '<button type="button" class="lb-t" data-m="in">로그인으로 돌아가기</button>'}</div>`);
    const f = b.querySelector('form'), i = f.elements, g = b.querySelector('.g');
    i.email.value = mail; say(note);
    b.querySelectorAll('[data-m]').forEach(t => { t.onclick = e => { e.stopPropagation(); mail = i.email.value.trim(); box(el, o, t.dataset.m, ''); }; });
    if (g) g.onclick = run(g, async () => {
      // 구글은 다른 앱 안의 브라우저에서 로그인을 막아요
      if (/KAKAOTALK/i.test(UA)) { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(o.open || location.href); return; }
      if (/NAVER\(inapp|Instagram|FBAN|FBAV|\bLine\//i.test(UA)) throw new Error('이 앱 안에서는 구글 로그인이 안 돼요. 메뉴에서 "다른 브라우저로 열기"를 눌러 주세요.');
      flag(0); ok(await (await o.auth()).signInWithOAuth({ provider: 'google', options: { redirectTo: o.redirect, queryParams: { prompt: 'select_account' } } }));
    });
    f.onsubmit = run(f.querySelector('.lb'), async () => {
      const email = mail = i.email.value.trim(), password = i.pw && i.pw.value, auth = await o.auth();
      if (mode === 'find') { ok(await auth.resetPasswordForEmail(email, { redirectTo: o.redirect })); flag(1); return box(el, o, 'in', '메일을 보냈어요. 메일의 링크를 이 기기에서 눌러 새 비밀번호를 정해 주세요.'); }
      flag(0);
      if (mode === 'up') {
        if (password !== i.pw2.value) throw new Error('비밀번호 두 개가 서로 달라요.');
        const d = ok(await auth.signUp({ email, password, options: { emailRedirectTo: o.redirect } }));
        if (d.user && d.user.identities && !d.user.identities.length) throw new Error('이미 가입된 이메일이에요. 로그인해 주세요.');
        if (!d.session) return box(el, o, 'in', '확인 메일을 보냈어요. 메일의 링크를 누른 다음 여기서 로그인해 주세요.');
      } else ok(await auth.signInWithPassword({ email, password }));
      if (o.done) await o.done();
    });
  }
  const main = (el, o) => box(el, o);

  // 비밀번호 찾기 메일의 링크로 들어온 화면인지. 사이트는 로그인된 화면을 그리기 전에 이 값을 먼저 봐요
  main.recovering = /type=recovery/.test(location.hash) || (q.has('code') && Date.now() - flag() < 36e5);
  if (q.has('code')) flag(0);
  main.newPassword = (el, o) => {
    const { box: b, run } = frame(el, o, `<h2>새 비밀번호 정하기</h2><form>${PW('pw', '새 비밀번호 (8자 이상)', 'new-password', 1)}${PW('pw2', '한 번 더', 'new-password', 1)}<button class="lb">저장하기</button></form>`);
    const f = b.querySelector('form');
    f.onsubmit = run(f.querySelector('.lb'), async () => {
      if (f.elements.pw.value !== f.elements.pw2.value) throw new Error('비밀번호 두 개가 서로 달라요.');
      ok(await (await o.auth()).updateUser({ password: f.elements.pw.value })); main.recovering = false; flag(0);
      if (o.done) await o.done();
    });
  };
  return main;
})();
