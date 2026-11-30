// Optum2013 Working LocalStorage Auth System
(function () {
    const USERS_KEY = 'optum2013_users';
    const SESSION_KEY = 'optum2013_current_user';

    function getUsers() {
        try {
            return JSON.parse(localStorage.getItem(USERS_KEY)) || {};
        } catch (e) {
            return {};
        }
    }

    function saveUsers(users) {
        localStorage.setItem(USERS_KEY, JSON.stringify(users));
    }

    function getCurrentUser() {
        try {
            return JSON.parse(localStorage.getItem(SESSION_KEY));
        } catch (e) {
            return null;
        }
    }

    function setCurrentUser(userObj) {
        if (userObj) {
            localStorage.setItem(SESSION_KEY, JSON.stringify(userObj));
        } else {
            localStorage.removeItem(SESSION_KEY);
        }
    }

    function formatToday() {
        const d = new Date();
        return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
    }

    function updateNavbar() {
        const header = document.querySelector('.header-2013');
        const navRight = document.querySelector('.nav-right');
        const navLinks = document.querySelector('.nav-links');
        if (!navRight) return;

        // Remove existing subnav if re-running
        const existingSubnav = document.querySelector('.subnav-2013');
        if (existingSubnav) existingSubnav.remove();

        const user = getCurrentUser();
        if (user) {
            if (navLinks) {
                navLinks.innerHTML = `
                    <a href="index.html">Home</a>
                    <a href="games.html">Games</a>
                    <a href="catalog.html">Catalog</a>
                    <a href="develop.html">Develop</a>
                    <a href="buildersclub.html">Builders Club</a>
                    <a href="forum.html">Forum</a>
                `;
            }

            const ageTag = user.isGuest ? 'Guest' : '13+';
            const robuxVal = user.robux !== undefined ? user.robux : 0;
            const tixVal = user.tix !== undefined ? user.tix : 0;

            navRight.innerHTML = `
                <div class="logged-in-hud">
                    <span class="hud-age-badge">${ageTag}</span>
                    <a href="profile.html" class="hud-username">${escapeHtml(user.username)}</a>
                    <span class="hud-divider"></span>
                    <a href="profile.html" class="hud-icon-btn" title="Messages">
                        <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor"><path d="M2 2h12a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1H6l-3 3v-3H2a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1z"/></svg>
                    </a>
                    <a href="profile.html#friendsSection" class="hud-icon-btn" title="Friends">
                        <svg viewBox="0 0 16 16" width="15" height="15" fill="currentColor"><path d="M6 7a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zm4.5.5a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM1.5 13c0-2.2 2-4 4.5-4s4.5 1.8 4.5 4H1.5zm9.5 0c0-1.5-.8-2.8-2-3.5.5-.2 1-.3 1.5-.3 2.2 0 4 1.6 4 3.8H11z"/></svg>
                    </a>
                    <span class="hud-divider"></span>
                    <a href="buildersclub.html" class="hud-currency" title="OptumBux">
                        <span class="curr-badge r-badge">R$</span>
                        <span>${robuxVal}</span>
                    </a>
                    <a href="buildersclub.html" class="hud-currency" title="Tickets">
                        <span class="curr-badge t-badge">T</span>
                        <span>${tixVal}</span>
                    </a>
                    <span class="hud-divider"></span>
                    <button type="button" id="optumLogoutBtn" class="hud-logout-link">Logout</button>
                </div>
            `;

            // Insert dark sub-navigation bar directly below the pink header
            if (header) {
                const subnav = document.createElement('div');
                subnav.className = 'subnav-2013';
                subnav.innerHTML = `
                    <div class="subnav-inner">
                        <a href="index.html">Home</a>
                        <a href="profile.html">Profile</a>
                        <a href="profile.html">Messages</a>
                        <a href="profile.html#friendsSection">Friends</a>
                        <a href="character.html">Avatar</a>
                        <a href="character.html">Inventory</a>
                        <a href="buildersclub.html">Trade</a>
                        <a href="buildersclub.html">Money</a>
                        <a href="forum.html">Groups</a>
                    </div>
                `;
                header.insertAdjacentElement('afterend', subnav);
            }

            const logoutBtn = document.getElementById('optumLogoutBtn');
            if (logoutBtn) {
                logoutBtn.addEventListener('click', function () {
                    setCurrentUser(null);
                    window.location.href = 'login.html';
                });
            }
        } else {
            if (navLinks) {
                navLinks.innerHTML = `
                    <a href="index.html">Home</a>
                    <a href="games.html">Games</a>
                    <a href="catalog.html">Catalog</a>
                    <a href="develop.html">Develop</a>
                    <a href="buildersclub.html">Builders Club</a>
                    <a href="forum.html">Forum</a>
                `;
            }
            navRight.innerHTML = `
                <a href="signup.html" class="signup-link">Sign Up</a>
                <span class="or-text">or</span>
                <a href="login.html" class="login-btn-2013">Login &#9662;</a>
            `;
        }
    }

    function escapeHtml(str) {
        return String(str)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    // Populate Date of Birth Dropdowns
    function populateDobSelects(monthId, dayId, yearId) {
        const monthEl = document.getElementById(monthId);
        const dayEl = document.getElementById(dayId);
        const yearEl = document.getElementById(yearId);
        if (!monthEl || !dayEl || !yearEl) return;

        const months = [
            'January', 'February', 'March', 'April', 'May', 'June',
            'July', 'August', 'September', 'October', 'November', 'December'
        ];
        months.forEach((m, idx) => {
            const opt = document.createElement('option');
            opt.value = idx + 1;
            opt.textContent = m;
            monthEl.appendChild(opt);
        });

        for (let d = 1; d <= 31; d++) {
            const opt = document.createElement('option');
            opt.value = d;
            opt.textContent = d;
            dayEl.appendChild(opt);
        }

        const currentYear = new Date().getFullYear();
        for (let y = currentYear - 5; y >= 1950; y--) {
            const opt = document.createElement('option');
            opt.value = y;
            opt.textContent = y;
            yearEl.appendChild(opt);
        }
    }

    // Initialize Login Page
    function initLoginPage() {
        const loginForm = document.getElementById('loginForm');
        if (!loginForm) return;

        populateDobSelects('quickMonth', 'quickDay', 'quickYear');

        const msgBox = document.getElementById('loginMessage');

        loginForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const username = document.getElementById('loginUsername').value.trim();
            const password = document.getElementById('loginPassword').value;

            if (!username || !password) {
                showMessage(msgBox, 'Please enter both a username and password.', 'error');
                return;
            }

            const users = getUsers();
            const key = username.toLowerCase();
            if (!users[key] || users[key].password !== password) {
                showMessage(msgBox, 'Incorrect username or password. Need an account? Click Sign Up!', 'error');
                return;
            }

            setCurrentUser({
                username: users[key].username,
                gender: users[key].gender || 'boy',
                dob: users[key].dob || '',
                joinDate: users[key].joinDate || formatToday(),
                robux: users[key].robux !== undefined ? users[key].robux : 0,
                tix: users[key].tix !== undefined ? users[key].tix : 0,
                blurb: users[key].blurb || '',
                friends: users[key].friends || [],
                followers: users[key].followers || 0,
                following: users[key].following || 0,
                placeVisits: users[key].placeVisits || 0,
                isGuest: false
            });
            showMessage(msgBox, 'Login successful! Redirecting to Home...', 'success');
            setTimeout(() => {
                window.location.href = 'index.html';
            }, 600);
        });

        // Quick DOB continue -> redirects to signup.html with pre-filled DOB
        const quickContinueBtn = document.getElementById('quickSignupContinue');
        if (quickContinueBtn) {
            quickContinueBtn.addEventListener('click', function () {
                const m = document.getElementById('quickMonth').value;
                const d = document.getElementById('quickDay').value;
                const y = document.getElementById('quickYear').value;
                const params = new URLSearchParams();
                if (m) params.set('m', m);
                if (d) params.set('d', d);
                if (y) params.set('y', y);
                const query = params.toString();
                window.location.href = 'signup.html' + (query ? '?' + query : '');
            });
        }

        // Play as Guest
        const guestBtn = document.getElementById('playAsGuestBtn');
        if (guestBtn) {
            guestBtn.addEventListener('click', function () {
                const guestNum = Math.floor(1000 + Math.random() * 9000);
                setCurrentUser({
                    username: 'Guest ' + guestNum,
                    gender: 'boy',
                    joinDate: formatToday(),
                    robux: 0,
                    tix: 0,
                    blurb: '',
                    friends: [],
                    followers: 0,
                    following: 0,
                    placeVisits: 0,
                    isGuest: true
                });
                window.location.href = 'games.html';
            });
        }
    }

    // Initialize Sign Up Page
    function initSignupPage() {
        const signupForm = document.getElementById('signupForm');
        if (!signupForm) return;

        populateDobSelects('signupMonth', 'signupDay', 'signupYear');

        // Pre-fill DOB if passed from login.html
        const params = new URLSearchParams(window.location.search);
        if (params.get('m')) document.getElementById('signupMonth').value = params.get('m');
        if (params.get('d')) document.getElementById('signupDay').value = params.get('d');
        if (params.get('y')) document.getElementById('signupYear').value = params.get('y');

        const avatarCards = document.querySelectorAll('.avatar-choice-card');
        avatarCards.forEach(card => {
            card.addEventListener('click', function () {
                const radio = this.querySelector('input[type="radio"]');
                if (radio) radio.checked = true;
                avatarCards.forEach(c => c.classList.remove('selected'));
                this.classList.add('selected');
            });
        });

        const msgBox = document.getElementById('signupMessage');

        signupForm.addEventListener('submit', function (e) {
            e.preventDefault();
            const month = document.getElementById('signupMonth').value;
            const day = document.getElementById('signupDay').value;
            const year = document.getElementById('signupYear').value;
            const genderEl = document.querySelector('input[name="gender"]:checked');
            const username = document.getElementById('signupUsername').value.trim();
            const password = document.getElementById('signupPassword').value;
            const confirmPassword = document.getElementById('signupConfirmPassword').value;

            if (!month || !day || !year) {
                showMessage(msgBox, 'Please select your full birthday (Month, Day, and Year).', 'error');
                return;
            }
            if (!genderEl) {
                showMessage(msgBox, 'Please choose whether you are a Boy or a Girl.', 'error');
                return;
            }
            if (username.length < 3 || username.length > 20) {
                showMessage(msgBox, 'Username must be between 3 and 20 characters.', 'error');
                return;
            }
            if (!/^[a-zA-Z0-9_]+$/.test(username)) {
                showMessage(msgBox, 'Username can only contain letters, numbers, and underscores.', 'error');
                return;
            }
            if (password.length < 4) {
                showMessage(msgBox, 'Password must be at least 4 characters long.', 'error');
                return;
            }
            if (password !== confirmPassword) {
                showMessage(msgBox, 'Passwords do not match.', 'error');
                return;
            }

            const users = getUsers();
            const key = username.toLowerCase();
            if (users[key]) {
                showMessage(msgBox, 'That username is already taken! Please choose another.', 'error');
                return;
            }

            const todayStr = formatToday();
            const newUserRecord = {
                username: username,
                password: password,
                gender: genderEl.value,
                dob: `${month}/${day}/${year}`,
                joinDate: todayStr,
                robux: 0,
                tix: 0,
                blurb: '',
                friends: [],
                followers: 0,
                following: 0,
                placeVisits: 0
            };

            users[key] = newUserRecord;
            saveUsers(users);

            setCurrentUser({
                username: username,
                gender: genderEl.value,
                dob: `${month}/${day}/${year}`,
                joinDate: todayStr,
                robux: 0,
                tix: 0,
                blurb: '',
                friends: [],
                followers: 0,
                following: 0,
                placeVisits: 0,
                isGuest: false
            });

            showMessage(msgBox, 'Account created! Welcome to Optum2013, ' + username + '!', 'success');
            setTimeout(() => {
                window.location.href = 'profile.html';
            }, 700);
        });
    }

    function showMessage(el, text, type) {
        if (!el) return;
        el.textContent = text;
        el.className = 'auth-message ' + type;
        el.style.display = 'block';
    }

    document.addEventListener('DOMContentLoaded', function () {
        updateNavbar();
        initLoginPage();
        initSignupPage();
    });
})();
