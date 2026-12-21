/* =====================================================================
 * FILE: public/app.js | EDIT VERSION: v6 (Full Code - Header, Keyboard, WebRTC, Emoji)
 * ===================================================================== */

(() => {
  /* ---------------- [APP v6 - START]: SOCKET, EMOJI (6 CATEGORIES, ~240) ---------------- */
  const socket = io();

  const DEFAULT_REACTIONS = ['❤️', '😂', '😮', '😢', '👍'];

  const EMOJI_CATEGORIES = {
    smileys: [
      '😀','😃','😄','😁','😆','😅','🤣','😂','🙂','🙃','😉','😊','😇','🥰','😍','🤩','😘','😗','😚','😙',
      '🥲','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🤫','🤔','🤐','🤨','😐','😑','😶','😏','😒','🙄','😬'
    ],
    gestures: [
      '👋','🤚','🖐','✋','🖖','👌','🤌','🤏','✌','🤞','🤟','🤘','🤙','👈','👉','👆','👇','☝','👍','👎',
      '✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','✍','💅','🤳','💪','👀','👂','🧠','🫀','🫂','🎉'
    ],
    hearts: [
      '❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❣','💕','💞','💓','💗','💖','💘','💝','💟','💯',
      '💢','💥','💫','💦','💨','🔥','⭐','🌟','✨','⚡','🔴','🟠','🟡','🟢','🔵','🟣','⚫','⚪','🟤','💎'
    ],
    nature: [
      '🌱','🌿','🍀','🍃','🌺','🌸','🌼','🌻','🌹','🌷','🌵','🌴','🌲','🌳','🌾','🍄','🌞','🌙','🌈','❄️',
      '💧','🌊','☁️','☀️','🐶','🐱','🐭','🐹','🐰','🦊','🐻','🐼','🐨','🐯','🦁','🐮','🐷','🐸','🐵','🦋'
    ],
    objects: [
      '📱','💻','⌨️','🖥️','📷','📸','🎥','🎞️','📞','☎️','📺','📻','⏰','⏳','💡','🔦','🔋','🔌','💰','💳',
      '🔧','🔨','⚙️','🔑','🔒','🔓','📦','🎁','🎈','✉️','📩','📝','📁','📂','📅','📌','📍','🧭','🚗','✈️'
    ],
    symbols: [
      '✅','❎','❗','❕','❓','❔','‼','⁉','⚠','🚫','⛔','🛑','⭕','❌','♻️','✳️','❇️','🌐','💠','Ⓜ️',
      '🌀','🏧','♿','🅿️','ℹ️','🔄','▶️','⏸️','⏹️','⏭️','⏮️','🔀','🔁','🔊','🔇','🔔','🔕','💬','🕒','✔️'
    ]
  };
  /* ---------------- [APP v6 - END]: SOCKET, EMOJI (6 CATEGORIES, ~240) ---------------- */

  /* ---------------- [APP v6 - START]: STATE & HELPERS ---------------- */
  function normUser(u) {
    return String(u || '').trim().toLowerCase().replace(/^@+/, '');
  }

  let sessionId = 'sess_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8);
  let currentUser = null;

  let state = {
    users: [],
    requests: [],
    messagesByPeer: {},
    calls: [],
    customReactions: [...DEFAULT_REACTIONS],
    profileMeta: {
      about: 'Available on CorePulse',
      phone: '',
      link: ''
    },
    mutedPeers: {},
    lockedPeers: {},
    disappearSecondsByPeer: {},
    settings: {
      showOnline: true,
      theme: 'dark',
      autoNightMode: 'disabled',
      soundAlert: true,
      largeText: false,
      highContrast: false
    }
  };

  const unlockedPeersSession = new Set();

  function mergeServerState(serverState) {
    if (!serverState || typeof serverState !== 'object') return;
    const mergedPeers = { ...(state.messagesByPeer || {}) };
    if (serverState.messagesByPeer && typeof serverState.messagesByPeer === 'object') {
      Object.keys(serverState.messagesByPeer).forEach((peerKey) => {
        const cleanPeer = normUser(peerKey);
        const srvList = Array.isArray(serverState.messagesByPeer[peerKey])
          ? serverState.messagesByPeer[peerKey]
          : [];
        const locList = Array.isArray(mergedPeers[cleanPeer]) ? mergedPeers[cleanPeer] : [];
        const byId = new Map();
        locList.forEach((m) => {
          if (m && m.id) byId.set(m.id, m);
        });
        srvList.forEach((m) => {
          if (m && m.id) {
            const old = byId.get(m.id);
            byId.set(m.id, old ? { ...old, ...m, uploading: false } : { ...m, uploading: false });
          }
        });
        mergedPeers[cleanPeer] = Array.from(byId.values()).sort(
          (a, b) => (a.sentAt || 0) - (b.sentAt || 0)
        );
      });
    }

    state = {
      ...state,
      ...serverState,
      users: Array.isArray(serverState.users) ? serverState.users : state.users,
      requests: Array.isArray(serverState.requests) ? serverState.requests : state.requests,
      messagesByPeer: mergedPeers,
      calls: Array.isArray(serverState.calls) ? serverState.calls : state.calls,
      customReactions: Array.isArray(serverState.customReactions) && serverState.customReactions.length
        ? serverState.customReactions
        : state.customReactions,
      profileMeta: serverState.profileMeta || state.profileMeta,
      mutedPeers: serverState.mutedPeers || state.mutedPeers,
      lockedPeers: serverState.lockedPeers || state.lockedPeers || {},
      disappearSecondsByPeer: serverState.disappearSecondsByPeer || state.disappearSecondsByPeer || {},
      settings: serverState.settings || state.settings
    };
  }

  let navHistory = ['chats'];
  let activeTab = 'chats';
  let activeChatFilter = 'all';
  let activeEmojiCategory = 'smileys';
  let activePeer = null;
  let replyingToMsg = null;
  let pendingLocation = null;
  let selectedLiveMinutes = 15;
  let selectedMessageIds = new Set();
  let selectedListItems = new Set();

  let verifiedAvailableUser = null;
  let activeDocForModal = null;
  let editingMsgObj = null;
  let pendingAvatarRawData = '';
  let pendingAvatarTransform = { scale: 1, x: 0, y: 0 };

  const presenceMap = new Map();
  let mediaRecorder = null;
  let audioChunks = [];
  let isRecording = false;
  let isAudioLocked = false;
  let holdTimer = null;
  let recordStartTime = 0;
  let recordTimerInterval = null;
  let pointerStartY = 0;
  let liveLocationWatchId = null;
  let liveLocationExpiryTimer = null;
  let reactionTargetMsgId = null;
  let ringInterval = null;
  let outgoingRingInterval = null;
  let wakeLockSentinel = null;
  /* ---------------- [APP v6 - END]: STATE & HELPERS ---------------- */

  /* ---------------- [APP v6 - START]: WEBRTC (STUN + OPTIONAL TURN) ---------------- */
  let rtcConfig = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
      { urls: 'stun:stun.services.mozilla.com:3478' }
    ]
  };

  async function loadIceServers() {
    try {
      const res = await fetch('/api/ice-servers', { credentials: 'include' });
      if (res.ok) {
        const data = await res.json();
        if (data && Array.isArray(data.iceServers) && data.iceServers.length > 0) {
          rtcConfig = { iceServers: data.iceServers };
        }
      }
    } catch (_) {
      // Fallback to default STUN list
    }
  }
  loadIceServers();

  let pc = null;
  let localStream = null;
  let remoteStream = null;
  let callPeer = null;
  let callKind = 'voice';
  let incomingOfferPayload = null;
  let pendingIceCandidates = [];
  let callNoAnswerTimer = null;
  let callDurationInterval = null;
  let callSeconds = 0;
  let isMuted = false;
  let isSpeakerOn = false;
  let isVideoEnabled = false;
  /* ---------------- [APP v6 - END]: WEBRTC (STUN + OPTIONAL TURN) ---------------- */

  /* ---------------- [APP v6 - START]: DOM REFERENCES ---------------- */
  const loginScreen = document.getElementById('login-screen');
  const chatScreen = document.getElementById('chat-screen');
  const loginForm = document.getElementById('login-form');
  const usernameInput = document.getElementById('username-input');
  const displayNameInput = document.getElementById('display-name-input');

  const globalBackBtn = document.getElementById('global-back-btn');
  const topTitleEl = document.getElementById('top-title');
  const topSubEl = document.getElementById('top-sub');
  const topOnlineIndicator = document.getElementById('top-online-indicator');
  const searchBtn = document.getElementById('search-user-btn');
  const topReqAlertBtn = document.getElementById('top-req-alert-btn');
  const topReqBadge = document.getElementById('top-req-badge');
  const moreDotsBtn = document.getElementById('more-dots-btn');
  const moreMenu = document.getElementById('more-menu');

  const listSelectionBar = document.getElementById('list-selection-bar');
  const listSelectedCount = document.getElementById('list-selected-count');
  const clearListSelectionBtn = document.getElementById('clear-list-selection-btn');
  const deleteSelectedListBtn = document.getElementById('delete-selected-list-btn');

  const navChatsBadge = document.getElementById('nav-chats-badge');
  const navUpdateBadge = document.getElementById('nav-update-badge');

  const userSearchPanel = document.getElementById('user-search-panel');
  const userSearchInput = document.getElementById('user-search-input');
  const checkUserBtn = document.getElementById('check-user-btn');
  const directRequestBtn = document.getElementById('direct-request-btn');
  const userSearchStatus = document.getElementById('user-search-status');
  const userSearchResults = document.getElementById('user-search-results');

  const tabViews = {
    chats: document.getElementById('tab-chats'),
    update: document.getElementById('tab-update'),
    calls: document.getElementById('tab-calls'),
    profile: document.getElementById('tab-profile')
  };

  const conversationDrawer = document.getElementById('conversation-drawer');
  const backToListBtn = document.getElementById('back-to-list-btn');
  const peerAvatarSmall = document.getElementById('peer-avatar-small');
  const peerHeaderTrigger = document.getElementById('peer-header-trigger');
  const peerNameEl = document.getElementById('peer-name');
  const peerUsernameEl = document.getElementById('peer-username');
  const peerOnlineDot = document.getElementById('peer-online-dot');
  const peerPresenceText = document.getElementById('peer-presence-text');
  const headerVideoCallBtn = document.getElementById('header-video-call-btn');
  const headerVoiceCallBtn = document.getElementById('header-voice-call-btn');
  const openPeerInfoBtn = document.getElementById('open-peer-info-btn');
  const messagesListEl = document.getElementById('messages-list');

  const replyPreviewBar = document.getElementById('reply-preview-bar');
  const replyToLabel = document.getElementById('reply-to-label');
  const replyToSnippet = document.getElementById('reply-to-snippet');
  const cancelReplyBtn = document.getElementById('cancel-reply-btn');

  const peerInfoDrawer = document.getElementById('peer-info-drawer');
  const closePeerInfoBtn = document.getElementById('close-peer-info-btn');
  const peerInfoBody = document.getElementById('peer-info-body');

  const utilityDrawer = document.getElementById('utility-drawer');
  const closeUtilityDrawerBtn = document.getElementById('close-utility-drawer-btn');
  const utilityDrawerTitle = document.getElementById('utility-drawer-title');
  const utilityDrawerBody = document.getElementById('utility-drawer-body');

  const callOverlay = document.getElementById('call-overlay');
  const callMinimizeBtn = document.getElementById('call-minimize-btn');
  const callPeerName = document.getElementById('call-peer-name');
  const callStatusLabel = document.getElementById('call-status-label');
  const callTimerLabel = document.getElementById('call-timer-label');
  const remoteVideoFrame = document.getElementById('remote-video-frame');
  const remoteVideoEl = document.getElementById('remote-video');
  const localVideoEl = document.getElementById('local-video');
  const callAvatarWrap = document.getElementById('call-avatar-wrap');
  const callAvatarCircle = document.getElementById('call-avatar-circle');
  const incomingCallBar = document.getElementById('incoming-call-bar');
  const attendCallBtn = document.getElementById('attend-call-btn');
  const cutIncomingCallBtn = document.getElementById('cut-incoming-call-btn');
  const noAnswerBar = document.getElementById('no-answer-bar');
  const noAnsCancelBtn = document.getElementById('no-ans-cancel-btn');
  const noAnsVoiceBtn = document.getElementById('no-ans-voice-btn');
  const noAnsRetryBtn = document.getElementById('no-ans-retry-btn');
  const activeCallControls = document.getElementById('active-call-controls');
  const toggleSpeakerBtn = document.getElementById('toggle-speaker-btn');
  const toggleVideoBtn = document.getElementById('toggle-video-btn');
  const toggleMuteBtn = document.getElementById('toggle-mute-btn');
  const endCallBtn = document.getElementById('end-call-btn');

  const normalSelectionBar = document.getElementById('normal-selection-bar');
  const messageSelectionBar = document.getElementById('message-selection-bar');
  const selectedCountLabel = document.getElementById('selected-count-label');
  const clearSelectionBtn = document.getElementById('clear-selection-btn');
  const starSelectedMsgsBtn = document.getElementById('star-selected-msgs-btn');
  const editSelectedMsgBtn = document.getElementById('edit-selected-msg-btn');
  const deleteSelectedMsgsBtn = document.getElementById('delete-selected-msgs-btn');
  const selectedMsgInfoBtn = document.getElementById('selected-msg-info-btn');
  const replySelectedMsgBtn = document.getElementById('reply-selected-msg-btn');
  const copySelectedMsgsBtn = document.getElementById('copy-selected-msgs-btn');
  const forwardSelectedMsgsBtn = document.getElementById('forward-selected-msgs-btn');

  const emojiBtn = document.getElementById('emoji-btn');
  const emojiPickerPanel = document.getElementById('emoji-picker-panel');
  const emojiCategoryTabs = document.getElementById('emoji-category-tabs');
  const emojiGridEl = document.getElementById('emoji-grid');
  const emojiSearchInput = document.getElementById('emoji-search-input');

  const attachBtn = document.getElementById('attach-btn');
  const attachMenuPanel = document.getElementById('attach-menu-panel');
  const galleryInput = document.getElementById('gallery-input');
  const videoInput = document.getElementById('video-input');
  const docInput = document.getElementById('doc-input');
  const avatarPhotoInput = document.getElementById('avatar-photo-input');

  const messageInput = document.getElementById('message-input');
  const sendTextBtn = document.getElementById('send-text-btn');
  const micBtn = document.getElementById('mic-btn');
  const lockedAudioBar = document.getElementById('locked-audio-bar');
  const audioTimerEl = document.getElementById('audio-timer');
  const audioModeLabel = document.getElementById('audio-mode-label');
  const cancelLockedAudioBtn = document.getElementById('cancel-locked-audio-btn');
  const sendLockedAudioBtn = document.getElementById('send-locked-audio-btn');

  const reactionPopover = document.getElementById('reaction-popover');
  const customEmojiInput = document.getElementById('custom-emoji-input');

  const modalBackdrop = document.getElementById('modal-backdrop');
  const infoModal = document.getElementById('info-modal');
  const infoModalBody = document.getElementById('info-modal-body');
  const closeInfoModalBtn = document.getElementById('close-info-modal-btn');

  const editMsgModal = document.getElementById('edit-msg-modal');
  const editMsgTitle = document.getElementById('edit-msg-title');
  const editImgControls = document.getElementById('edit-img-controls');
  const editImgScale = document.getElementById('edit-img-scale');
  const editImgRotate = document.getElementById('edit-img-rotate');
  const editMsgTextarea = document.getElementById('edit-msg-textarea');
  const closeEditMsgBtn = document.getElementById('close-edit-msg-btn');
  const cancelEditMsgBtn = document.getElementById('cancel-edit-msg-btn');
  const saveEditMsgBtn = document.getElementById('save-edit-msg-btn');

  const avatarCropModal = document.getElementById('avatar-crop-modal');
  const avatarCropImg = document.getElementById('avatar-crop-img');
  const avatarZoomRange = document.getElementById('avatar-zoom-range');
  const avatarXRange = document.getElementById('avatar-x-range');
  const avatarYRange = document.getElementById('avatar-y-range');
  const closeAvatarCropBtn = document.getElementById('close-avatar-crop-btn');
  const cancelAvatarCropBtn = document.getElementById('cancel-avatar-crop-btn');
  const applyAvatarCropBtn = document.getElementById('apply-avatar-crop-btn');

  const docViewModal = document.getElementById('doc-view-modal');
  const docViewTitle = document.getElementById('doc-view-title');
  const docViewContent = document.getElementById('doc-view-content');
  const closeDocViewBtn = document.getElementById('close-doc-view-btn');
  const saveDocFromModalBtn = document.getElementById('save-doc-from-modal-btn');

  const locationConfirmModal = document.getElementById('location-confirm-modal');
  const locConfirmModeText = document.getElementById('loc-confirm-mode-text');
  const locConfirmCoords = document.getElementById('loc-confirm-coords');
  const liveTimerSelector = document.getElementById('live-timer-selector');
  const cancelLocConfirmBtn = document.getElementById('cancel-loc-confirm-btn');
  const sendLocConfirmBtn = document.getElementById('send-loc-confirm-btn');

  const forwardModal = document.getElementById('forward-modal');
  const forwardTargetsList = document.getElementById('forward-targets-list');
  const closeForwardModalBtn = document.getElementById('close-forward-modal-btn');
  /* ---------------- [APP v6 - END]: DOM REFERENCES ---------------- */

  /* ---------------- [APP v6 - START]: KEYBOARD & VIEWPORT FRAME FIX ---------------- */
  function scrollMessagesToBottom() {
    if (!messagesListEl) return;
    requestAnimationFrame(() => {
      messagesListEl.scrollTop = messagesListEl.scrollHeight;
    });
  }

  function handleViewportResize() {
    if (!window.visualViewport || !conversationDrawer) return;
    const vv = window.visualViewport;
    if (conversationDrawer.classList.contains('open')) {
      conversationDrawer.style.height = `${vv.height}px`;
      conversationDrawer.style.top = `${vv.offsetTop}px`;
      scrollMessagesToBottom();
    } else {
      conversationDrawer.style.height = '';
      conversationDrawer.style.top = '';
    }
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', handleViewportResize);
    window.visualViewport.addEventListener('scroll', handleViewportResize);
  }

  if (messageInput) {
    messageInput.addEventListener('focus', () => {
      setTimeout(() => {
        handleViewportResize();
        scrollMessagesToBottom();
      }, 150);
    });
    messageInput.addEventListener('blur', () => {
      setTimeout(() => {
        conversationDrawer.style.height = '';
        conversationDrawer.style.top = '';
      }, 120);
    });
  }
  /* ---------------- [APP v6 - END]: KEYBOARD & VIEWPORT FRAME FIX ---------------- */

  /* ---------------- [APP v6 - START]: REPLY, SELECTION & MEDIA HELPERS ---------------- */
  function setReplyTarget(msg) {
    if (!msg || msg.type === 'system') return;
    const snippet = msg.type === 'text' ? msg.text : `[${msg.type}]`;
    replyingToMsg = {
      id: msg.id,
      sender: msg.sender,
      snippet
    };
    replyToLabel.textContent = `@${msg.sender}`;
    replyToSnippet.textContent = snippet;
    replyPreviewBar.classList.remove('hidden');
    messageInput.focus();
  }

  function clearReplyTarget() {
    replyingToMsg = null;
    replyPreviewBar.classList.add('hidden');
  }

  function toggleMessageMark(msgId) {
    const prevScrollTop = messagesListEl.scrollTop;
    if (selectedMessageIds.has(msgId)) {
      selectedMessageIds.delete(msgId);
    } else {
      selectedMessageIds.add(msgId);
    }
    updateSelectionToolbar();
    renderMessages(false);
    messagesListEl.scrollTop = prevScrollTop;
  }

  function updateSelectionToolbar() {
    const count = selectedMessageIds.size;
    if (count > 0) {
      normalSelectionBar.classList.add('hidden');
      listSelectionBar.classList.add('hidden');
      messageSelectionBar.classList.remove('hidden');
      if (selectedCountLabel) selectedCountLabel.textContent = String(count);

      let canEditOne = false;
      if (count === 1 && activePeer) {
        const [onlyId] = Array.from(selectedMessageIds);
        const targetMsg = getMessages(activePeer).find((m) => m.id === onlyId);
        if (targetMsg) {
          const fifteenMinMs = 15 * 60 * 1000;
          if (targetMsg.type === 'image') {
            canEditOne = true;
          } else if (targetMsg.type === 'text' && targetMsg.sentAt) {
            canEditOne = Date.now() - targetMsg.sentAt <= fifteenMinMs;
          }
        }
      }

      if (selectedMsgInfoBtn) {
        selectedMsgInfoBtn.disabled = count !== 1;
        selectedMsgInfoBtn.classList.toggle('disabled-icon', count !== 1);
      }
      if (replySelectedMsgBtn) {
        replySelectedMsgBtn.disabled = count !== 1;
        replySelectedMsgBtn.classList.toggle('disabled-icon', count !== 1);
      }
      if (editSelectedMsgBtn) {
        editSelectedMsgBtn.disabled = !canEditOne;
        editSelectedMsgBtn.classList.toggle('disabled-icon', !canEditOne);
      }
    } else {
      messageSelectionBar.classList.add('hidden');
      if (selectedListItems.size > 0) {
        listSelectionBar.classList.remove('hidden');
      } else {
        normalSelectionBar.classList.remove('hidden');
      }
      if (selectedCountLabel) selectedCountLabel.textContent = '0';
    }
  }

  function compressImageFileToDataUrl(file, maxSide = 960, quality = 0.78) {
    return new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        const rawUrl = String(reader.result || '');
        if (!rawUrl.startsWith('data:image/')) {
          resolve(rawUrl);
          return;
        }
        const img = new Image();
        img.onload = () => {
          let w = img.width || maxSide;
          let h = img.height || maxSide;
          if (w > maxSide || h > maxSide) {
            if (w >= h) {
              h = Math.round((h * maxSide) / w);
              w = maxSide;
            } else {
              w = Math.round((w * maxSide) / h);
              h = maxSide;
            }
          }
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, w, h);
          try {
            resolve(canvas.toDataURL('image/jpeg', quality));
          } catch (_) {
            resolve(rawUrl);
          }
        };
        img.onerror = () => resolve(rawUrl);
        img.src = rawUrl;
      };
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
  }

  function openChatMediaViewer(peer) {
    const cleanPeer = normUser(peer || activePeer);
    if (!cleanPeer) return;
    const msgs = getMessages(cleanPeer);
    const mediaItems = msgs.filter(
      (m) => m.type === 'image' || m.type === 'video' || m.type === 'document'
    );

    utilityDrawerTitle.textContent = `Media & Docs • @${cleanPeer}`;
    if (mediaItems.length === 0) {
      utilityDrawerBody.innerHTML = `<div class="empty-state">No media or documents in this chat</div>`;
      utilityDrawer.classList.remove('hidden');
      return;
    }

    utilityDrawerBody.innerHTML = mediaItems
      .map((m, idx) => {
        if (m.type === 'image') {
          return `
            <div class="list-item" data-media-idx="${idx}">
              <img src="${m.mediaUrl}" alt="${escapeHtml(m.fileName || 'Image')}" style="width:54px;height:54px;object-fit:cover;border-radius:8px;" />
              <div class="item-body">
                <div class="item-title">${escapeHtml(m.fileName || 'Photo')}</div>
                <div class="item-sub">Image • ${escapeHtml(formatTime12h(m.sentAt))}</div>
              </div>
            </div>
          `;
        }
        if (m.type === 'video') {
          return `
            <div class="list-item" data-media-idx="${idx}">
              <video src="${m.mediaUrl}" preload="metadata" style="width:54px;height:54px;object-fit:cover;border-radius:8px;"></video>
              <div class="item-body">
                <div class="item-title">${escapeHtml(m.fileName || 'Video')}</div>
                <div class="item-sub">Video • ${escapeHtml(formatTime12h(m.sentAt))}</div>
              </div>
            </div>
          `;
        }
        return `
          <div class="list-item" data-media-idx="${idx}">
            <div class="item-body">
              <div class="item-title">${escapeHtml(m.fileName || 'Document')}</div>
              <div class="item-sub">Document • ${escapeHtml(formatTime12h(m.sentAt))}</div>
            </div>
          </div>
        `;
      })
      .join('');

    utilityDrawerBody.querySelectorAll('[data-media-idx]').forEach((el) => {
      el.addEventListener('click', () => {
        const item = mediaItems[Number(el.dataset.mediaIdx)];
        if (!item) return;
        if (item.type === 'document') {
          openDocumentViewer(item);
          return;
        }
        infoModalBody.innerHTML = item.type === 'image'
          ? `<img src="${item.mediaUrl}" alt="Media" style="max-width:100%;max-height:70vh;border-radius:10px;display:block;margin:0 auto;" />`
          : `<video src="${item.mediaUrl}" controls autoplay playsinline style="max-width:100%;max-height:70vh;border-radius:10px;display:block;margin:0 auto;"></video>`;
        modalBackdrop.classList.remove('hidden');
        infoModal.classList.remove('hidden');
      });
    });

    utilityDrawer.classList.remove('hidden');
  }

  function pruneExpiredDisappearingMessages(peer) {
    const cleanPeer = normUser(peer);
    if (!cleanPeer) return false;
    const sec = Number((state.disappearSecondsByPeer && state.disappearSecondsByPeer[cleanPeer]) || 0);
    if (!sec || sec <= 0) return false;
    const msgs = getMessages(cleanPeer);
    const cutoff = Date.now() - sec * 1000;
    const kept = msgs.filter((m) => !m.sentAt || m.sentAt > cutoff);
    if (kept.length !== msgs.length) {
      state.messagesByPeer[cleanPeer] = kept;
      return true;
    }
    return false;
  }

  setInterval(() => {
    if (!currentUser) return;
    let changed = false;
    Object.keys(state.disappearSecondsByPeer || {}).forEach((peer) => {
      if (pruneExpiredDisappearingMessages(peer)) changed = true;
    });
    if (changed) {
      syncStateToServer();
      if (activePeer) renderMessages(false);
      renderChatsTab();
    }
  }, 5000);

  function canOpenPeerChat(peer) {
    const cleanPeer = normUser(peer);
    const isLocked = Boolean(state.lockedPeers && state.lockedPeers[cleanPeer]);
    if (!isLocked || unlockedPeersSession.has(cleanPeer)) return true;
    const ok = window.confirm(`Chat with @${cleanPeer} is locked. Unlock and open?`);
    if (ok) {
      unlockedPeersSession.add(cleanPeer);
      return true;
    }
    return false;
  }

  function formatLiveLocationEndTimeLabel(msg) {
    if (!msg || !msg.location) return '';
    if (msg.location.mode !== 'live' || !msg.location.durationMinutes) {
      return 'Current Location';
    }
    const baseTime = msg.location.startedAt || msg.sentAt || Date.now();
    const endTs = baseTime + Number(msg.location.durationMinutes) * 60 * 1000;
    return `Live (${msg.location.durationMinutes}m) • Ends ${formatTime12h(endTs)}`;
  }
  /* ---------------- [APP v6 - END]: REPLY, SELECTION & MEDIA HELPERS ---------------- */

  /* ---------------- [APP v6 - START]: CORE SYNC, THEME & AUDIO TONES ---------------- */
  function syncStateToServer() {
    if (!currentUser) return;
    socket.emit('sync-user-state', {
      username: normUser(currentUser.username),
      displayName: currentUser.displayName,
      state
    });
  }

  function resolveEffectiveTheme() {
    const mode = (state.settings && state.settings.autoNightMode) || 'disabled';
    if (mode === 'disabled') {
      return (state.settings && state.settings.theme) || 'dark';
    }
    if (mode === 'system') {
      return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches
        ? 'light'
        : 'dark';
    }
    const hour = new Date().getHours();
    if (mode === 'scheduled') {
      return hour >= 19 || hour < 6 ? 'dark' : 'light';
    }
    if (mode === 'adaptive') {
      return hour >= 18 || hour < 7 ? 'dark' : 'light';
    }
    return 'dark';
  }

  function applyAccessibilityAndTheme() {
    const activeTheme = resolveEffectiveTheme();
    document.body.classList.toggle('font-large', Boolean(state.settings && state.settings.largeText));
    document.body.classList.toggle('high-contrast', Boolean(state.settings && state.settings.highContrast));
    document.body.classList.toggle('theme-light', activeTheme === 'light');
  }

  function formatTime12h(ts) {
    if (!ts) return '';
    return new Date(ts).toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true
    });
  }

  function formatDateTime12h(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });
  }

  function formatDuration(sec) {
    const cleanSec = Math.max(0, Math.round(Number(sec) || 0));
    const mm = String(Math.floor(cleanSec / 60)).padStart(2, '0');
    const ss = String(cleanSec % 60).padStart(2, '0');
    return `${mm}:${ss}`;
  }

  function triggerPushNotification(title, body) {
    if (!state.settings || state.settings.soundAlert === false) return;
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(title, { body });
      } catch (_) {}
    }
  }

  function playTonePattern(freq1, freq2, gainPeak, durationSec) {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq1, now);
      if (freq2) {
        osc.frequency.setValueAtTime(freq2, now + durationSec * 0.5);
      }
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.01, gainPeak), now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + durationSec);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + durationSec + 0.03);
      setTimeout(() => ctx.close().catch(() => {}), Math.round((durationSec + 0.15) * 1000));
    } catch (_) {}
  }

  function playIncomingRingTone() {
    stopIncomingRingTone();
    if (!state.settings || state.settings.soundAlert === false) return;
    const triggerBeep = () => playTonePattern(760, 920, 0.14, 0.45);
    triggerBeep();
    ringInterval = setInterval(triggerBeep, 1500);
  }

  function stopIncomingRingTone() {
    if (ringInterval) {
      clearInterval(ringInterval);
      ringInterval = null;
    }
  }

  function playOutgoingCallingTone() {
    stopOutgoingCallingTone();
    if (!state.settings || state.settings.soundAlert === false) return;
    const triggerRingback = () => playTonePattern(440, 440, 0.05, 0.65);
    triggerRingback();
    outgoingRingInterval = setInterval(triggerRingback, 2200);
  }

  function stopOutgoingCallingTone() {
    if (outgoingRingInterval) {
      clearInterval(outgoingRingInterval);
      outgoingRingInterval = null;
    }
  }

  function stopAllCallTones() {
    stopIncomingRingTone();
    stopOutgoingCallingTone();
  }

  async function acquireCallWakeLock() {
    try {
      if ('wakeLock' in navigator && navigator.wakeLock && !wakeLockSentinel) {
        wakeLockSentinel = await navigator.wakeLock.request('screen');
      }
    } catch (_) {}
  }

  async function releaseCallWakeLock() {
    try {
      if (wakeLockSentinel) {
        await wakeLockSentinel.release();
        wakeLockSentinel = null;
      }
    } catch (_) {}
  }

  async function applyAudioOutputRouting() {
    remoteVideoEl.muted = false;
    if (typeof remoteVideoEl.setSinkId === 'function') {
      try {
        const devices = await navigator.mediaDevices.enumerateDevices();
        const outputs = devices.filter((d) => d.kind === 'audiooutput');
        if (outputs.length > 0) {
          const speakerDev = outputs.find((d) => /speaker|loud/i.test(d.label));
          const earpieceDev = outputs.find((d) => /earpiece|handset|receiver/i.test(d.label));
          const targetDev = isSpeakerOn ? (speakerDev || outputs[0]) : (earpieceDev || outputs[0]);
          if (targetDev && targetDev.deviceId) {
            await remoteVideoEl.setSinkId(targetDev.deviceId);
          }
        }
      } catch (_) {}
    }
    try {
      await remoteVideoEl.play();
    } catch (_) {}
  }

  function setupMovableSelfView() {
    let dragging = false;
    let offsetX = 0;
    let offsetY = 0;

    localVideoEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      dragging = true;
      const rect = localVideoEl.getBoundingClientRect();
      const stageRect = document.getElementById('call-stage').getBoundingClientRect();
      localVideoEl.style.right = 'auto';
      localVideoEl.style.bottom = 'auto';
      localVideoEl.style.left = `${rect.left - stageRect.left}px`;
      localVideoEl.style.top = `${rect.top - stageRect.top}px`;
      offsetX = e.clientX - rect.left;
      offsetY = e.clientY - rect.top;
    });

    window.addEventListener('pointermove', (e) => {
      if (!dragging) return;
      const stageRect = document.getElementById('call-stage').getBoundingClientRect();
      const elW = localVideoEl.offsetWidth || 104;
      const elH = localVideoEl.offsetHeight || 156;
      let nextLeft = e.clientX - stageRect.left - offsetX;
      let nextTop = e.clientY - stageRect.top - offsetY;
      nextLeft = Math.max(8, Math.min(nextLeft, stageRect.width - elW - 8));
      nextTop = Math.max(8, Math.min(nextTop, stageRect.height - elH - 8));
      localVideoEl.style.left = `${nextLeft}px`;
      localVideoEl.style.top = `${nextTop}px`;
    });

    window.addEventListener('pointerup', () => {
      dragging = false;
    });
  }

  setupMovableSelfView();
  /* ---------------- [APP v6 - END]: CORE SYNC, THEME & AUDIO TONES ---------------- */

  /* ---------------- [APP v6 - START]: CALL ENGINE ---------------- */
  function setCallAvatarView(peer) {
    const u = getUserObj(peer);
    const letter = (u.displayName || peer || 'U').slice(0, 1).toUpperCase();
    if (u.avatarUrl) {
      callAvatarCircle.innerHTML = `<img src="${u.avatarUrl}" alt="${escapeHtml(letter)}" />`;
    } else {
      callAvatarCircle.textContent = letter;
    }
  }

  function syncVideoStageUI() {
    const hasRemoteVideo = Boolean(
      remoteStream && remoteStream.getVideoTracks().some((t) => t.enabled && !t.muted)
    );
    const showVideo = callKind === 'video' && (isVideoEnabled || hasRemoteVideo);
    remoteVideoFrame.classList.toggle('hidden', !showVideo);
    localVideoEl.classList.toggle('hidden', !(callKind === 'video' && isVideoEnabled));
    callAvatarWrap.classList.toggle('hidden', showVideo);
    toggleVideoBtn.classList.toggle('active-toggle', isVideoEnabled);
    toggleMuteBtn.classList.toggle('active-toggle', isMuted);
    toggleSpeakerBtn.classList.toggle('active-toggle', isSpeakerOn);
  }

  async function flushPendingIceCandidates() {
    if (!pc || !pc.remoteDescription) return;
    while (pendingIceCandidates.length > 0) {
      const cand = pendingIceCandidates.shift();
      try {
        await pc.addIceCandidate(new RTCIceCandidate(cand));
      } catch (_) {}
    }
  }

  async function createPeerConnection(targetPeer) {
    if (pc) {
      pc.close();
      pc = null;
    }
    await loadIceServers();

    remoteStream = new MediaStream();
    remoteVideoEl.srcObject = remoteStream;
    remoteVideoEl.muted = false;
    pendingIceCandidates = [];

    const activeRtcConfig = {
      ...rtcConfig,
      iceCandidatePoolSize: 10
    };

    pc = new RTCPeerConnection(activeRtcConfig);

    pc.onicecandidate = (ev) => {
      if (ev.candidate && targetPeer) {
        socket.emit('call-ice-candidate', {
          from: normUser(currentUser.username),
          to: normUser(targetPeer),
          candidate: ev.candidate
        });
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (!pc) return;
      if (pc.iceConnectionState === 'failed' && typeof pc.restartIce === 'function') {
        pc.restartIce();
      }
    };

    pc.ontrack = (ev) => {
      if (ev.track) {
        remoteStream.addTrack(ev.track);
      } else if (ev.streams && ev.streams[0]) {
        ev.streams[0].getTracks().forEach((tr) => remoteStream.addTrack(tr));
      }
      remoteVideoEl.srcObject = remoteStream;
      applyAudioOutputRouting();
      syncVideoStageUI();
    };

    try {
      const videoConstraints = callKind === 'video'
        ? {
            width: { ideal: 640, max: 640 },
            height: { ideal: 480, max: 480 },
            frameRate: { ideal: 20, max: 24 },
            facingMode: 'user'
          }
        : false;

      localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1
        },
        video: videoConstraints
      });
      localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
      if (callKind === 'video') {
        localVideoEl.srcObject = localStream;
        localVideoEl.play().catch(() => {});
        isVideoEnabled = localStream.getVideoTracks().length > 0;
      } else {
        isVideoEnabled = false;
      }
    } catch (_) {
      localStream = null;
      isVideoEnabled = false;
    }

    syncVideoStageUI();
  }

  function startCallTimer() {
    clearInterval(callDurationInterval);
    callSeconds = 0;
    callTimerLabel.textContent = '00:00';
    callDurationInterval = setInterval(() => {
      callSeconds += 1;
      callTimerLabel.textContent = formatDuration(callSeconds);
    }, 1000);
  }

  function clearCallTimers() {
    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer = null;
    clearInterval(callDurationInterval);
    callDurationInterval = null;
    stopAllCallTones();
  }

  function logCallRecord(peer, kind, status) {
    const cleanPeer = normUser(peer);
    if (!cleanPeer) return;
    state.calls.push({ peer: cleanPeer, kind, status, at: Date.now() });
    if (getRelationWith(cleanPeer) === 'accepted') {
      const msgs = getMessages(cleanPeer);
      const now = Date.now();
      msgs.push({
        id: 'call_' + now + '_' + Math.random().toString(36).slice(2, 6),
        sender: normUser(currentUser.username),
        to: cleanPeer,
        type: 'call',
        text: '',
        callSummary: { kind, status },
        starred: false,
        sentAt: now,
        receivedAt: now,
        readAt: null,
        reactions: []
      });
    }
    syncStateToServer();
    renderCallsTab();
    renderChatsTab();
    updateBadges();
    if (activePeer === cleanPeer) renderMessages(false);
  }

  async function startOutgoingCall(peer, kind) {
    const cleanPeer = normUser(peer);
    if (!cleanPeer || !currentUser) return;

    await loadIceServers();
    cleanupCallMediaAndOverlay();
    callPeer = cleanPeer;
    callKind = kind === 'video' ? 'video' : 'voice';
    isMuted = false;
    isSpeakerOn = callKind === 'video';
    incomingOfferPayload = null;

    callPeerName.textContent = getUserDisplayName(cleanPeer);
    callStatusLabel.textContent = callKind === 'video' ? 'Video calling...' : 'Calling...';
    callTimerLabel.textContent = '00:00';
    callAvatarCircle.classList.add('call-ring-anim');
    setCallAvatarView(cleanPeer);

    incomingCallBar.classList.add('hidden');
    noAnswerBar.classList.add('hidden');
    activeCallControls.classList.remove('hidden');
    callOverlay.classList.remove('hidden');
    acquireCallWakeLock();
    playOutgoingCallingTone();

    await createPeerConnection(cleanPeer);

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      socket.emit('call-offer', {
        from: normUser(currentUser.username),
        fromName: currentUser.displayName,
        to: cleanPeer,
        kind: callKind,
        offer
      });
    } catch (_) {}

    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer = setTimeout(() => {
      if (!callOverlay.classList.contains('hidden') && callSeconds === 0) {
        stopOutgoingCallingTone();
        callAvatarCircle.classList.remove('call-ring-anim');
        callStatusLabel.textContent = 'No answer';
        activeCallControls.classList.add('hidden');
        noAnswerBar.classList.remove('hidden');
        socket.emit('call-no-answer', {
          from: normUser(currentUser.username),
          to: cleanPeer,
          kind: callKind
        });
        logCallRecord(cleanPeer, callKind, 'No answer');
      }
    }, 30000);
  }

  async function showIncomingCallUI(payload) {
    const fromUser = normUser(payload.from);
    if (!fromUser || !currentUser) return;

    stopAllCallTones();
    ensureUserExists(fromUser, payload.fromName || fromUser);
    callPeer = fromUser;
    callKind = payload.kind === 'video' ? 'video' : 'voice';
    incomingOfferPayload = payload;
    isMuted = false;
    isSpeakerOn = callKind === 'video';
    isVideoEnabled = false;

    callPeerName.textContent = getUserDisplayName(fromUser);
    callStatusLabel.textContent = callKind === 'video' ? 'Incoming video call' : 'Incoming voice call';
    callTimerLabel.textContent = '';
    callAvatarCircle.classList.add('call-ring-anim');
    setCallAvatarView(fromUser);
    syncVideoStageUI();

    noAnswerBar.classList.add('hidden');
    activeCallControls.classList.add('hidden');
    incomingCallBar.classList.remove('hidden');
    callOverlay.classList.remove('hidden');
    acquireCallWakeLock();
    playIncomingRingTone();
    triggerPushNotification(
      callKind === 'video' ? 'Incoming Video Call' : 'Incoming Voice Call',
      `${getUserDisplayName(fromUser)} (@${fromUser})`
    );

    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer = setTimeout(() => {
      if (!callOverlay.classList.contains('hidden') && !incomingCallBar.classList.contains('hidden')) {
        rejectIncomingCall();
      }
    }, 30000);
  }

  async function attendIncomingCall() {
    stopAllCallTones();
    if (!incomingOfferPayload || !callPeer) return;
    await loadIceServers();
    const payload = incomingOfferPayload;
    incomingOfferPayload = null;
    callAvatarCircle.classList.remove('call-ring-anim');

    incomingCallBar.classList.add('hidden');
    activeCallControls.classList.remove('hidden');
    callStatusLabel.textContent = 'Connected';

    await createPeerConnection(callPeer);

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
      await flushPendingIceCandidates();
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      socket.emit('call-answer', {
        from: normUser(currentUser.username),
        to: callPeer,
        answer
      });
    } catch (_) {}

    await applyAudioOutputRouting();
    startCallTimer();
  }

  function rejectIncomingCall() {
    stopAllCallTones();
    const target = callPeer;
    incomingOfferPayload = null;
    if (target && currentUser) {
      socket.emit('call-reject', {
        from: normUser(currentUser.username),
        to: target
      });
      logCallRecord(target, callKind, 'Declined');
    }
    cleanupCallMediaAndOverlay();
  }

  function endCallSession(notifyPeer = true) {
    clearCallTimers();
    const target = callPeer;
    const statusText = callSeconds > 0 ? formatDuration(callSeconds) : 'Ended';
    if (notifyPeer && target && currentUser) {
      socket.emit('call-end', {
        from: normUser(currentUser.username),
        to: target
      });
      logCallRecord(target, callKind, statusText);
    }
    cleanupCallMediaAndOverlay();
  }

  function cleanupCallMediaAndOverlay() {
    clearCallTimers();
    releaseCallWakeLock();
    callAvatarCircle.classList.remove('call-ring-anim');
    if (localStream) {
      localStream.getTracks().forEach((t) => t.stop());
      localStream = null;
    }
    if (remoteStream) {
      remoteStream.getTracks().forEach((t) => t.stop());
      remoteStream = null;
    }
    if (pc) {
      pc.close();
      pc = null;
    }
    pendingIceCandidates = [];
    remoteVideoEl.srcObject = null;
    localVideoEl.srcObject = null;
    callPeer = null;
    incomingOfferPayload = null;
    callSeconds = 0;
    isSpeakerOn = false;
    isMuted = false;
    isVideoEnabled = false;
    callOverlay.classList.add('hidden');
    incomingCallBar.classList.add('hidden');
    noAnswerBar.classList.add('hidden');
    activeCallControls.classList.add('hidden');
  }
  /* ---------------- [APP v6 - END]: CALL ENGINE ---------------- */

  
  /* ---------------- [APP v6 - START]: USERS, SEARCH, REQUESTS & NAVIGATION ---------------- */
  function formatPresenceSingleLine(peer) {
    const clean = normUser(peer);
    if (!clean) return 'Offline';
    const p = presenceMap.get(clean);
    if (p && p.online && p.showOnline !== false) {
      return 'Online';
    }
    if (p && p.lastSeen) {
      return `Last seen ${formatTime12h(p.lastSeen)}`;
    }
    return 'Offline';
  }

  function refreshPeerHeaderPresence() {
    if (!activePeer) return;
    const p = presenceMap.get(activePeer);
    const isOnline = Boolean(p && p.online && p.showOnline !== false);
    peerOnlineDot.classList.toggle('online', isOnline);
    peerPresenceText.textContent = formatPresenceSingleLine(activePeer);
  }

  function ensureUserExists(username, displayName = '', avatarUrl = '') {
    const clean = normUser(username);
    if (!clean) return null;
    let existing = state.users.find((u) => normUser(u.username) === clean);
    if (!existing) {
      existing = {
        username: clean,
        displayName: (displayName || clean).trim(),
        avatarUrl: avatarUrl || ''
      };
      state.users.push(existing);
    } else {
      if (displayName && displayName.trim()) existing.displayName = displayName.trim();
      if (avatarUrl) existing.avatarUrl = avatarUrl;
    }
    return existing;
  }

  function getUserObj(username) {
    const clean = normUser(username);
    return state.users.find((x) => normUser(x.username) === clean) || { username: clean, displayName: clean, avatarUrl: '' };
  }

  function getUserDisplayName(username) {
    return getUserObj(username).displayName || normUser(username);
  }

  function renderAvatarHtml(userOrName, cls = 'avatar-circle') {
    const u = typeof userOrName === 'string' ? getUserObj(userOrName) : userOrName;
    const letter = (u.displayName || u.username || 'U').slice(0, 1).toUpperCase();
    if (u.avatarUrl) {
      return `<div class="${cls}"><img src="${u.avatarUrl}" alt="${escapeHtml(letter)}" /></div>`;
    }
    return `<div class="${cls}">${escapeHtml(letter)}</div>`;
  }

  function updateSmallPeerAvatar(peer) {
    const u = getUserObj(peer);
    const letter = (u.displayName || peer || 'U').slice(0, 1).toUpperCase();
    if (u.avatarUrl) {
      peerAvatarSmall.innerHTML = `<img src="${u.avatarUrl}" alt="${escapeHtml(letter)}" />`;
    } else {
      peerAvatarSmall.textContent = letter;
    }
  }

  function getMessages(peerUsername) {
    const key = normUser(peerUsername);
    if (!Array.isArray(state.messagesByPeer[key])) {
      state.messagesByPeer[key] = [];
    }
    return state.messagesByPeer[key];
  }

  function getUnreadCountForPeer(peerUsername) {
    const me = normUser(currentUser && currentUser.username);
    const msgs = getMessages(peerUsername);
    return msgs.filter((m) => m.type !== 'system' && normUser(m.sender) !== me && !m.readAt).length;
  }

  function getTotalUnreadCount() {
    const me = normUser(currentUser && currentUser.username);
    if (!me) return 0;
    let total = 0;
    Object.keys(state.messagesByPeer).forEach((peer) => {
      if (normUser(peer) !== me) {
        total += getUnreadCountForPeer(peer);
      }
    });
    return total;
  }

  function getIncomingPendingRequestsCount() {
    const me = normUser(currentUser && currentUser.username);
    if (!me) return 0;
    return state.requests.filter((r) => r.status === 'pending' && normUser(r.to) === me).length;
  }

  function updateBadges() {
    const unreadTotal = getTotalUnreadCount();
    const pendingReqs = getIncomingPendingRequestsCount();

    if (unreadTotal > 0) {
      navChatsBadge.textContent = String(unreadTotal);
      navChatsBadge.classList.remove('hidden');
    } else {
      navChatsBadge.classList.add('hidden');
    }

    if (pendingReqs > 0) {
      topReqBadge.textContent = String(pendingReqs);
      topReqAlertBtn.classList.remove('hidden');
      navUpdateBadge.textContent = String(pendingReqs);
      navUpdateBadge.classList.remove('hidden');
    } else {
      topReqAlertBtn.classList.add('hidden');
      navUpdateBadge.classList.add('hidden');
    }
  }

  function getRelationWith(peerUsername) {
    const me = normUser(currentUser && currentUser.username);
    const peer = normUser(peerUsername);
    if (!me || !peer || me === peer) return 'self';

    const accepted = state.requests.find(
      (r) =>
        r.status === 'accepted' &&
        ((normUser(r.from) === me && normUser(r.to) === peer) ||
          (normUser(r.to) === me && normUser(r.from) === peer))
    );
    if (accepted) return 'accepted';

    const outgoingPending = state.requests.find(
      (r) => r.status === 'pending' && normUser(r.from) === me && normUser(r.to) === peer
    );
    if (outgoingPending) return 'outgoing_pending';

    const incomingPending = state.requests.find(
      (r) => r.status === 'pending' && normUser(r.from) === peer && normUser(r.to) === me
    );
    if (incomingPending) return 'incoming_pending';

    return 'none';
  }

  function handleSearchInputChange() {
    if (activeTab === 'chats') {
      renderChatsTab();
      return;
    }
    verifiedAvailableUser = null;
    directRequestBtn.disabled = true;
    userSearchStatus.classList.add('hidden');
    userSearchResults.innerHTML = '';
  }

  function runUserSearchCheck() {
    if (activeTab !== 'update') {
      renderChatsTab();
      return;
    }
    const me = normUser(currentUser && currentUser.username);
    const query = normUser(userSearchInput.value);
    verifiedAvailableUser = null;
    directRequestBtn.disabled = true;

    if (!query || query === me) {
      userSearchStatus.classList.add('hidden');
      userSearchResults.innerHTML = '';
      return;
    }

    socket.emit('search-registered-user', { query }, (res = {}) => {
      const matched = Array.isArray(res.matches) ? res.matches : [];
      const filtered = matched.filter((u) => normUser(u.username) !== me);

      if (filtered.length === 0) {
        userSearchStatus.classList.remove('hidden');
        userSearchStatus.innerHTML = `<span class="muted">Not registered or active: @${escapeHtml(query)}</span>`;
        userSearchResults.innerHTML = '';
        return;
      }

      const exact = filtered.find((u) => normUser(u.username) === query) || filtered[0];
      const cleanMatch = normUser(exact.username);
      ensureUserExists(cleanMatch, exact.displayName || cleanMatch, exact.avatarUrl || '');
      syncStateToServer();

      userSearchStatus.classList.remove('hidden');
      userSearchStatus.innerHTML = `<span class="avail-dot-green"></span><span class="avail-text-green">@${escapeHtml(cleanMatch)} Available</span>`;

      const rel = getRelationWith(cleanMatch);
      if (rel === 'none') {
        verifiedAvailableUser = cleanMatch;
        directRequestBtn.disabled = false;
      }

      let actionHtml = '';
      if (rel === 'accepted') {
        actionHtml = `<button type="button" class="pill-btn" data-search-open="${escapeHtml(cleanMatch)}">Open Chat</button>`;
      } else if (rel === 'outgoing_pending') {
        actionHtml = `<span class="badge-muted">Requested</span>`;
      } else if (rel === 'incoming_pending') {
        const req = state.requests.find((r) => normUser(r.from) === cleanMatch && normUser(r.to) === me);
        actionHtml = `
          <button type="button" class="pill-btn search-accept-btn"
            data-req-id="${escapeHtml(req ? req.id : '')}"
            data-req-from="${escapeHtml(cleanMatch)}"
            data-req-to="${escapeHtml(me)}">Accept</button>
        `;
      } else {
        actionHtml = `<button type="button" class="pill-btn" data-send-req="${escapeHtml(cleanMatch)}">Request</button>`;
      }

      userSearchResults.innerHTML = `
        <div class="search-row">
          <div>
            <strong>${escapeHtml(getUserDisplayName(cleanMatch))}</strong>
            <span class="muted">@${escapeHtml(cleanMatch)}</span>
          </div>
          ${actionHtml}
        </div>
      `;

      userSearchResults.querySelectorAll('[data-send-req]').forEach((btn) => {
        btn.addEventListener('click', () => sendRequestTo(btn.dataset.sendReq));
      });

      userSearchResults.querySelectorAll('[data-search-open]').forEach((btn) => {
        btn.addEventListener('click', () => {
          userSearchPanel.classList.add('hidden');
          openChatWith(btn.dataset.searchOpen, true);
        });
      });

      userSearchResults.querySelectorAll('.search-accept-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          acceptRequest(btn.dataset.reqId, btn.dataset.reqFrom, btn.dataset.reqTo);
        });
      });
    });
  }

  function sendRequestTo(targetUsername) {
    const me = normUser(currentUser && currentUser.username);
    const cleanTarget = normUser(targetUsername || verifiedAvailableUser);
    if (!me || !cleanTarget || cleanTarget === me) return;

    ensureUserExists(cleanTarget);

    const existing = state.requests.find(
      (r) =>
        (normUser(r.from) === me && normUser(r.to) === cleanTarget) ||
        (normUser(r.from) === cleanTarget && normUser(r.to) === me)
    );

    if (!existing) {
      const reqObj = {
        id: 'req_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        from: me,
        to: cleanTarget,
        status: 'pending',
        createdAt: Date.now()
      };
      state.requests.push(reqObj);
      syncStateToServer();
      socket.emit('chat-request', reqObj);
    }

    directRequestBtn.disabled = true;
    renderAll();
  }

  function acceptRequest(requestId, fromUser = '', toUser = '') {
    const me = normUser(currentUser && currentUser.username);
    if (!me) return;

    let req = state.requests.find((r) => r.id === requestId);
    if (!req && (fromUser || toUser)) {
      const f = normUser(fromUser);
      const t = normUser(toUser);
      req = state.requests.find(
        (r) =>
          (normUser(r.from) === f && normUser(r.to) === t) ||
          (normUser(r.from) === t && normUser(r.to) === f)
      );
    }

    if (!req) {
      const peer = normUser(fromUser) === me ? normUser(toUser) : normUser(fromUser);
      if (!peer) return;
      req = {
        id: requestId || 'req_' + Date.now(),
        from: peer,
        to: me,
        status: 'accepted',
        acceptedAt: Date.now()
      };
      state.requests.push(req);
    } else {
      req.status = 'accepted';
      req.acceptedAt = Date.now();
    }

    const peer = normUser(req.from) === me ? normUser(req.to) : normUser(req.from);
    ensureUserExists(peer);

    syncStateToServer();
    socket.emit('accept-request', {
      requestId: req.id,
      from: normUser(req.from),
      to: normUser(req.to)
    });
    renderAll();
  }

  function ensureAcceptedConnection(peer) {
    const me = normUser(currentUser && currentUser.username);
    const cleanPeer = normUser(peer);
    if (!me || !cleanPeer || me === cleanPeer) return;
    ensureUserExists(cleanPeer);
    if (getRelationWith(cleanPeer) !== 'accepted') {
      state.requests.push({
        id: 'req_sync_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6),
        from: cleanPeer,
        to: me,
        status: 'accepted',
        createdAt: Date.now()
      });
    }
  }

  function openChatWith(peerUsername, pushStep = true) {
    const me = normUser(currentUser && currentUser.username);
    const peer = normUser(peerUsername);
    if (!peer || peer === me) return;
    if (!canOpenPeerChat(peer)) return;

    ensureAcceptedConnection(peer);
    if (pruneExpiredDisappearingMessages(peer)) {
      syncStateToServer();
    }

    activePeer = peer;
    replyingToMsg = null;
    replyPreviewBar.classList.add('hidden');
    pendingLocation = null;
    selectedMessageIds.clear();
    updateSelectionToolbar();

    const msgs = getMessages(peer);
    const now = Date.now();
    let changed = false;
    for (const m of msgs) {
      if (normUser(m.sender) === peer && !m.readAt) {
        m.readAt = now;
        if (!m.receivedAt) m.receivedAt = now;
        changed = true;
      }
    }
    if (changed) {
      syncStateToServer();
      socket.emit('message-read', { by: me, peer, readAt: now });
    }

    peerNameEl.textContent = getUserDisplayName(peer);
    peerUsernameEl.textContent = `@${peer}`;
    updateSmallPeerAvatar(peer);
    refreshPeerHeaderPresence();
    socket.emit('get-presence', { target: peer });

    conversationDrawer.classList.add('open');
    handleViewportResize();
    if (pushStep) {
      try {
        history.pushState({ cpLayer: 'chat', peer }, '');
      } catch (_) {}
    }

    renderMessages(true);
    renderChatsTab();
    updateBadges();
  }

  function closeChatDrawer() {
    activePeer = null;
    replyingToMsg = null;
    replyPreviewBar.classList.add('hidden');
    pendingLocation = null;
    selectedMessageIds.clear();
    updateSelectionToolbar();
    hideReactionPopover();
    hidePanels();
    peerInfoDrawer.classList.add('hidden');
    conversationDrawer.style.height = '';
    conversationDrawer.style.top = '';
    conversationDrawer.classList.remove('open');
  }

  function handleStepBack() {
    if (!callOverlay.classList.contains('hidden')) {
      if (!incomingCallBar.classList.contains('hidden')) {
        rejectIncomingCall();
      } else {
        endCallSession(true);
      }
      return;
    }
    if (selectedMessageIds.size > 0) {
      selectedMessageIds.clear();
      updateSelectionToolbar();
      renderMessages(false);
      return;
    }
    if (selectedListItems.size > 0) {
      clearListSelection();
      return;
    }
    if (!modalBackdrop.classList.contains('hidden')) {
      infoModal.classList.add('hidden');
      editMsgModal.classList.add('hidden');
      avatarCropModal.classList.add('hidden');
      docViewModal.classList.add('hidden');
      locationConfirmModal.classList.add('hidden');
      forwardModal.classList.add('hidden');
      modalBackdrop.classList.add('hidden');
      pendingLocation = null;
      activeDocForModal = null;
      editingMsgObj = null;
      return;
    }
    if (!utilityDrawer.classList.contains('hidden')) {
      utilityDrawer.classList.add('hidden');
      return;
    }
    if (!peerInfoDrawer.classList.contains('hidden')) {
      peerInfoDrawer.classList.add('hidden');
      return;
    }
    if (!replyPreviewBar.classList.contains('hidden')) {
      clearReplyTarget();
      return;
    }
    if (
      !emojiPickerPanel.classList.contains('hidden') ||
      !attachMenuPanel.classList.contains('hidden') ||
      !moreMenu.classList.contains('hidden')
    ) {
      hidePanels();
      return;
    }
    if (!userSearchPanel.classList.contains('hidden')) {
      userSearchPanel.classList.add('hidden');
      return;
    }
    if (document.activeElement === messageInput) {
      messageInput.blur();
      return;
    }
    if (conversationDrawer.classList.contains('open')) {
      closeChatDrawer();
      return;
    }
    if (navHistory.length > 1) {
      navHistory.pop();
      const prevTab = navHistory[navHistory.length - 1];
      switchTab(prevTab, false);
    }
  }

  window.addEventListener('popstate', () => {
    if (currentUser) {
      handleStepBack();
    }
  });
  /* ---------------- [APP v6 - END]: USERS, SEARCH, REQUESTS & NAVIGATION ---------------- */

  /* ---------------- [APP v6 - START]: LIST SELECTION, SETTINGS & PEER INFO ---------------- */
  function updateListSelectionBar() {
    const count = selectedListItems.size;
    if (count > 0) {
      normalSelectionBar.classList.add('hidden');
      listSelectionBar.classList.remove('hidden');
      listSelectedCount.textContent = String(count);
    } else {
      listSelectionBar.classList.add('hidden');
      normalSelectionBar.classList.remove('hidden');
    }
  }

  function clearListSelection() {
    selectedListItems.clear();
    updateListSelectionBar();
    renderChatsTab();
    renderUpdateTab();
    renderCallsTab();
  }

  function toggleListSelection(kind, key) {
    const token = `${kind}:${key}`;
    if (selectedListItems.has(token)) {
      selectedListItems.delete(token);
    } else {
      selectedListItems.add(token);
    }
    updateListSelectionBar();
    renderChatsTab();
    renderUpdateTab();
    renderCallsTab();
  }

  function deleteSelectedListItems() {
    if (selectedListItems.size === 0) return;
    const callIndicesToRemove = new Set();

    selectedListItems.forEach((token) => {
      const [kind, key] = token.split(':');
      if (kind === 'chat') {
        const peer = normUser(key);
        delete state.messagesByPeer[peer];
        state.calls = state.calls.filter((c) => normUser(c.peer) !== peer);
      } else if (kind === 'request') {
        state.requests = state.requests.filter((r) => r.id !== key);
      } else if (kind === 'call') {
        callIndicesToRemove.add(Number(key));
      }
    });

    if (callIndicesToRemove.size > 0) {
      state.calls = state.calls.filter((_, idx) => !callIndicesToRemove.has(idx));
    }

    selectedListItems.clear();
    updateListSelectionBar();
    syncStateToServer();
    renderAll();
  }

  function bindLongPressListItem(el, kind, key, onTap) {
    let pressTimer = null;
    let longPressed = false;

    el.addEventListener('pointerdown', () => {
      longPressed = false;
      pressTimer = setTimeout(() => {
        longPressed = true;
        toggleListSelection(kind, key);
      }, 420);
    });

    const cancelPress = () => {
      if (pressTimer) {
        clearTimeout(pressTimer);
        pressTimer = null;
      }
    };

    el.addEventListener('pointerup', cancelPress);
    el.addEventListener('pointercancel', cancelPress);
    el.addEventListener('pointerleave', cancelPress);

    el.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      if (longPressed) {
        longPressed = false;
        return;
      }
      if (selectedListItems.size > 0) {
        toggleListSelection(kind, key);
        return;
      }
      if (typeof onTap === 'function') onTap();
    });
  }

  function openStarredDrawer() {
    const starredItems = [];
    Object.keys(state.messagesByPeer).forEach((peer) => {
      const msgs = getMessages(peer);
      msgs.forEach((m) => {
        if (m.starred && m.type !== 'system') {
          starredItems.push({ peer, msg: m });
        }
      });
    });

    utilityDrawerTitle.textContent = 'Starred messages';
    if (starredItems.length === 0) {
      utilityDrawerBody.innerHTML = `<div class="empty-state">No starred messages</div>`;
    } else {
      utilityDrawerBody.innerHTML = starredItems
        .map(({ peer, msg }) => {
          const preview = msg.type === 'text' ? msg.text : `[${msg.type}]`;
          return `
            <div class="list-item" data-jump-peer="${escapeHtml(peer)}">
              <div class="item-body">
                <div class="item-top-line">
                  <span class="item-title">${escapeHtml(getUserDisplayName(peer))} <span class="muted">@${escapeHtml(peer)}</span></span>
                  <span class="item-time">${escapeHtml(formatTime12h(msg.sentAt))}</span>
                </div>
                <div class="item-sub">${escapeHtml(preview)}</div>
              </div>
            </div>
          `;
        })
        .join('');

      utilityDrawerBody.querySelectorAll('[data-jump-peer]').forEach((el) => {
        el.addEventListener('click', () => {
          utilityDrawer.classList.add('hidden');
          openChatWith(el.dataset.jumpPeer, true);
        });
      });
    }
    utilityDrawer.classList.remove('hidden');
  }

  function markAllMessagesRead() {
    const me = normUser(currentUser.username);
    if (!me) return;
    const now = Date.now();
    Object.keys(state.messagesByPeer).forEach((peer) => {
      const msgs = getMessages(peer);
      let touched = false;
      msgs.forEach((m) => {
        if (normUser(m.sender) !== me && !m.readAt) {
          m.readAt = now;
          if (!m.receivedAt) m.receivedAt = now;
          touched = true;
        }
      });
      if (touched) {
        socket.emit('message-read', { by: me, peer: normUser(peer), readAt: now });
      }
    });
    syncStateToServer();
    renderChatsTab();
    updateBadges();
    if (activePeer) renderMessages(false);
  }

  function openSettingsDrawer(subSection = null) {
    const me = normUser(currentUser.username);
    const meta = state.profileMeta || {};
    utilityDrawerTitle.textContent = subSection ? `Settings • ${subSection}` : 'Settings';

    if (!subSection) {
      const sections = [
        { key: 'Account', desc: `@${me} • ${currentUser.displayName}` },
        { key: 'Privacy', desc: 'Online & Last seen status' },
        { key: 'Lists', desc: 'All & Unread chat filters' },
        { key: 'Chats', desc: 'Chat history & Mute list' },
        { key: 'Appearance', desc: 'Theme & Auto-Night Mode' },
        { key: 'Notifications', desc: 'Message & Call sound alerts' },
        { key: 'Accessibility', desc: 'Text size & High contrast' }
      ];

      utilityDrawerBody.innerHTML = sections
        .map(
          (s) => `
          <div class="profile-row" data-settings-sec="${escapeHtml(s.key)}">
            <div>
              <strong>${escapeHtml(s.key)}</strong>
              <div class="item-sub">${escapeHtml(s.desc)}</div>
            </div>
            <span class="muted">›</span>
          </div>
        `
        )
        .join('');

      utilityDrawerBody.querySelectorAll('[data-settings-sec]').forEach((row) => {
        row.addEventListener('click', () => openSettingsDrawer(row.dataset.settingsSec));
      });
    } else if (subSection === 'Account') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <div class="info-row"><span class="info-label">Username</span><span>@${escapeHtml(me)}</span></div>
          <div class="info-row"><span class="info-label">Name</span><span>${escapeHtml(currentUser.displayName)}</span></div>
          <div class="info-row"><span class="info-label">About</span><span>${escapeHtml(meta.about || 'Available on CorePulse')}</span></div>
          <div class="info-row"><span class="info-label">Phone</span><span>${escapeHtml(meta.phone || 'Not set')}</span></div>
          <div class="info-row"><span class="info-label">Link</span><span>${escapeHtml(meta.link || `corepulse.chat/@${me}`)}</span></div>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
          <button type="button" id="settings-logout-btn" class="btn-danger-red">Logout</button>
        </div>
      `;
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
      document.getElementById('settings-logout-btn').onclick = () => logoutUser(true);
    } else if (subSection === 'Privacy') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <label class="info-row" style="cursor:pointer;">
            <span>Show Online & Last Seen</span>
            <input type="checkbox" id="opt-show-online" ${state.settings.showOnline ? 'checked' : ''} />
          </label>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('opt-show-online').onchange = (e) => {
        state.settings.showOnline = e.target.checked;
        topOnlineIndicator.classList.toggle('hidden', !state.settings.showOnline);
        syncStateToServer();
        socket.emit('update-profile-sync', {
          username: me,
          displayName: currentUser.displayName,
          avatarUrl: getUserObj(me).avatarUrl || '',
          showOnline: state.settings.showOnline
        });
      };
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    } else if (subSection === 'Lists') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <div class="info-row"><span class="info-label">Default List</span><span>All Chats</span></div>
          <div class="info-row"><span class="info-label">Unread Filter</span><span>Enabled</span></div>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    } else if (subSection === 'Chats') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <button type="button" id="opt-read-all" class="small-outline-btn">Mark All Messages as Read</button>
          <button type="button" id="opt-clear-all-chats" class="small-outline-btn">Clear All Messages</button>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('opt-read-all').onclick = markAllMessagesRead;
      document.getElementById('opt-clear-all-chats').onclick = () => {
        state.messagesByPeer = {};
        syncStateToServer();
        renderChatsTab();
        updateBadges();
      };
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    } else if (subSection === 'Appearance') {
      const currentNightMode = state.settings.autoNightMode || 'disabled';
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <div class="field" style="margin-bottom:4px;">
            <label for="opt-auto-night">Auto-Night Mode</label>
            <select id="opt-auto-night">
              <option value="disabled" ${currentNightMode === 'disabled' ? 'selected' : ''}>Disabled (Manual)</option>
              <option value="system" ${currentNightMode === 'system' ? 'selected' : ''}>System Default</option>
              <option value="scheduled" ${currentNightMode === 'scheduled' ? 'selected' : ''}>Scheduled (Night 7PM–6AM)</option>
              <option value="adaptive" ${currentNightMode === 'adaptive' ? 'selected' : ''}>Adaptive (Evening/Morning)</option>
            </select>
          </div>
          <label class="info-row" style="cursor:pointer;">
            <span>Light Theme</span>
            <input type="checkbox" id="opt-light-theme" ${state.settings.theme === 'light' ? 'checked' : ''} />
          </label>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('opt-auto-night').onchange = (e) => {
        state.settings.autoNightMode = e.target.value;
        applyAccessibilityAndTheme();
        syncStateToServer();
      };
      document.getElementById('opt-light-theme').onchange = (e) => {
        state.settings.theme = e.target.checked ? 'light' : 'dark';
        state.settings.autoNightMode = 'disabled';
        applyAccessibilityAndTheme();
        syncStateToServer();
      };
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    } else if (subSection === 'Notifications') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <label class="info-row" style="cursor:pointer;">
            <span>Message & Call Alerts</span>
            <input type="checkbox" id="opt-sound-alert" ${state.settings.soundAlert ? 'checked' : ''} />
          </label>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('opt-sound-alert').onchange = (e) => {
        state.settings.soundAlert = e.target.checked;
        if (e.target.checked && 'Notification' in window && Notification.permission === 'default') {
          Notification.requestPermission().catch(() => {});
        }
        syncStateToServer();
      };
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    } else if (subSection === 'Accessibility') {
      utilityDrawerBody.innerHTML = `
        <div class="settings-detail-card">
          <label class="info-row" style="cursor:pointer;">
            <span>Large Text</span>
            <input type="checkbox" id="opt-large-text" ${state.settings.largeText ? 'checked' : ''} />
          </label>
          <label class="info-row" style="cursor:pointer;">
            <span>High Contrast</span>
            <input type="checkbox" id="opt-high-contrast" ${state.settings.highContrast ? 'checked' : ''} />
          </label>
          <button type="button" id="settings-back-btn" class="small-outline-btn">Back to Settings</button>
        </div>
      `;
      document.getElementById('opt-large-text').onchange = (e) => {
        state.settings.largeText = e.target.checked;
        applyAccessibilityAndTheme();
        syncStateToServer();
      };
      document.getElementById('opt-high-contrast').onchange = (e) => {
        state.settings.highContrast = e.target.checked;
        applyAccessibilityAndTheme();
        syncStateToServer();
      };
      document.getElementById('settings-back-btn').onclick = () => openSettingsDrawer(null);
    }

    utilityDrawer.classList.remove('hidden');
  }

  function openPeerInfoDrawer() {
    if (!activePeer) return;
    const u = getUserObj(activePeer);
    const msgs = getMessages(activePeer);
    const mediaCount = msgs.filter((m) => m.type === 'image' || m.type === 'video' || m.type === 'document').length;
    const isMutedPeer = Boolean(state.mutedPeers && state.mutedPeers[activePeer]);
    const isLockedPeer = Boolean(state.lockedPeers && state.lockedPeers[activePeer]);
    const disappearSec = Number((state.disappearSecondsByPeer && state.disappearSecondsByPeer[activePeer]) || 0);

    peerInfoBody.innerHTML = `
      <div class="profile-hero">
        ${renderAvatarHtml(u, 'avatar-lg')}
        <h3>${escapeHtml(u.displayName)}</h3>
        <p class="muted">@${escapeHtml(activePeer)} • ${escapeHtml(formatPresenceSingleLine(activePeer))}</p>
      </div>
      <div class="profile-section">
        <div class="profile-row" id="peer-toggle-mute-row">
          <span>Mute notifications</span>
          <strong>${isMutedPeer ? 'Muted' : 'Off'}</strong>
        </div>
        <div class="profile-row" id="peer-open-media-row">
          <span>Media, links and docs</span>
          <strong>${mediaCount} ›</strong>
        </div>
        <div class="profile-row" id="peer-toggle-disappear-row">
          <span>Disappearing messages</span>
          <strong>${disappearSec > 0 ? `${disappearSec}s` : 'Off'}</strong>
        </div>
        <div class="profile-row" id="peer-toggle-lock-row">
          <span>Chat lock</span>
          <strong>${isLockedPeer ? 'Locked' : 'Off'}</strong>
        </div>
      </div>
    `;

    document.getElementById('peer-toggle-mute-row').addEventListener('click', () => {
      if (!state.mutedPeers) state.mutedPeers = {};
      state.mutedPeers[activePeer] = !state.mutedPeers[activePeer];
      syncStateToServer();
      openPeerInfoDrawer();
    });

    document.getElementById('peer-open-media-row').addEventListener('click', () => {
      peerInfoDrawer.classList.add('hidden');
      openChatMediaViewer(activePeer);
    });

    document.getElementById('peer-toggle-disappear-row').addEventListener('click', () => {
      if (!state.disappearSecondsByPeer) state.disappearSecondsByPeer = {};
      const cur = Number(state.disappearSecondsByPeer[activePeer] || 0);
      const next = cur === 0 ? 60 : cur === 60 ? 300 : 0;
      state.disappearSecondsByPeer[activePeer] = next;
      syncStateToServer();
      openPeerInfoDrawer();
    });

    document.getElementById('peer-toggle-lock-row').addEventListener('click', () => {
      if (!state.lockedPeers) state.lockedPeers = {};
      const nextLocked = !state.lockedPeers[activePeer];
      state.lockedPeers[activePeer] = nextLocked;
      if (nextLocked) {
        unlockedPeersSession.add(activePeer);
      } else {
        unlockedPeersSession.delete(activePeer);
      }
      syncStateToServer();
      renderChatsTab();
      openPeerInfoDrawer();
    });

    peerInfoDrawer.classList.remove('hidden');
  }

  function hidePanels() {
    moreMenu.classList.add('hidden');
    emojiPickerPanel.classList.add('hidden');
    attachMenuPanel.classList.add('hidden');
  }

  function updateComposerActionState() {
    const hasText = messageInput.value.trim().length > 0;
    if (hasText) {
      sendTextBtn.classList.remove('hidden');
      micBtn.classList.add('hidden');
    } else {
      sendTextBtn.classList.add('hidden');
      if (!isAudioLocked) {
        micBtn.classList.remove('hidden');
      }
    }
  }
  /* ---------------- [APP v6 - END]: LIST SELECTION, SETTINGS & PEER INFO ---------------- */

  /* ---------------- [APP v6 - START]: MESSAGES, ACTIONS & RENDERING ---------------- */
  function createMessageObject(peerUsername, payload) {
    const me = normUser(currentUser.username);
    const peer = normUser(peerUsername);
    const now = Date.now();

    const msg = {
      id: 'm_' + now + '_' + Math.random().toString(36).slice(2, 7),
      sender: me,
      to: peer,
      type: payload.type || 'text',
      text: payload.text || '',
      replyTo: replyingToMsg ? { ...replyingToMsg } : null,
      mediaUrl: payload.mediaUrl || '',
      fileName: payload.fileName || '',
      durationSec: payload.durationSec || 0,
      mediaTransform: payload.mediaTransform || null,
      location: payload.location || null,
      callSummary: payload.callSummary || null,
      starred: false,
      editedAt: null,
      uploading: Boolean(payload.uploading),
      sentAt: now,
      receivedAt: null,
      readAt: null,
      reactions: []
    };

    clearReplyTarget();

    const msgs = getMessages(peer);
    msgs.push(msg);
    renderMessages(true);
    renderChatsTab();
    updateBadges();

    socket.emit('send-message', {
      ...msg,
      from: me,
      to: peer
    });

    syncStateToServer();
    return msg;
  }

  function formatRichTextHtml(rawText) {
    let html = escapeHtml(rawText || '');
    html = html
      .split('\n')
      .map((line) => {
        if (/^&gt;\s?/.test(line)) {
          return `<div class="msg-quote-block">${line.replace(/^&gt;\s?/, '')}</div>`;
        }
        return line;
      })
      .join('<br />');

    html = html.replace(/```([\s\S]+?)```/g, '<code>$1</code>');
    html = html.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    html = html.replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>');
    html = html.replace(/_([^_\n]+)_/g, '<em>$1</em>');
    html = html.replace(/~([^~\n]+)~/g, '<del>$1</del>');
    return html;
  }

  function renderStatusTicks(msg) {
    if (normUser(msg.sender) !== normUser(currentUser.username)) return '';
    const isRead = Boolean(msg.readAt);
    const isReceived = Boolean(msg.receivedAt) || isRead;
    const isSent = Boolean(msg.sentAt) || isReceived;

    const c1 = isSent ? 'tick-black' : 'tick-dim';
    const c2 = isReceived ? 'tick-green' : 'tick-dim';
    const c3 = isRead ? 'tick-red' : 'tick-dim';

    const checkSvg = `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.5L6 12L13.5 4"/></svg>`;

    return `
      <span class="msg-ticks" title="Sent / Delivered / Read">
        <span class="tick ${c1}">${checkSvg}</span>
        <span class="tick ${c2}">${checkSvg}</span>
        <span class="tick ${c3}">${checkSvg}</span>
      </span>
    `;
  }

  function openEditMessageModal() {
    if (!activePeer || selectedMessageIds.size !== 1) return;
    const [msgId] = Array.from(selectedMessageIds);
    const msg = getMessages(activePeer).find((m) => m.id === msgId);
    if (!msg) return;

    const fifteenMinMs = 15 * 60 * 1000;
    if (msg.type === 'text' && msg.sentAt && Date.now() - msg.sentAt > fifteenMinMs) {
      return;
    }

    editingMsgObj = msg;
    if (msg.type === 'image') {
      editMsgTitle.textContent = 'Edit Image';
      editImgControls.classList.remove('hidden');
      const tr = msg.mediaTransform || { scale: 1, rotate: 0 };
      editImgScale.value = String(tr.scale || 1);
      editImgRotate.value = String(tr.rotate || 0);
      editMsgTextarea.value = msg.text || '';
    } else {
      editMsgTitle.textContent = 'Edit Message (15m)';
      editImgControls.classList.add('hidden');
      editMsgTextarea.value = msg.text || '';
    }

    modalBackdrop.classList.remove('hidden');
    editMsgModal.classList.remove('hidden');
    editMsgTextarea.focus();
  }

  function closeEditMessageModal() {
    editMsgModal.classList.add('hidden');
    editingMsgObj = null;
    if (
      infoModal.classList.contains('hidden') &&
      avatarCropModal.classList.contains('hidden') &&
      docViewModal.classList.contains('hidden') &&
      locationConfirmModal.classList.contains('hidden') &&
      forwardModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  }

  closeEditMsgBtn.addEventListener('click', closeEditMessageModal);
  cancelEditMsgBtn.addEventListener('click', closeEditMessageModal);

  saveEditMsgBtn.addEventListener('click', () => {
    if (!editingMsgObj || !activePeer) return;
    const updatedText = editMsgTextarea.value.trim();

    if (editingMsgObj.type === 'image') {
      editingMsgObj.mediaTransform = {
        scale: Number(editImgScale.value) || 1,
        rotate: Number(editImgRotate.value) || 0
      };
      editingMsgObj.text = updatedText;
      editingMsgObj.editedAt = Date.now();
    } else if (editingMsgObj.type === 'text' && updatedText) {
      editingMsgObj.text = updatedText;
      editingMsgObj.editedAt = Date.now();
    }

    socket.emit('edit-message-sync', {
      msgId: editingMsgObj.id,
      from: normUser(currentUser.username),
      to: normUser(activePeer),
      text: editingMsgObj.text,
      mediaTransform: editingMsgObj.mediaTransform,
      editedAt: editingMsgObj.editedAt
    });

    selectedMessageIds.clear();
    updateSelectionToolbar();
    closeEditMessageModal();
    renderMessages(false);
    renderChatsTab();
    syncStateToServer();
  });

  function starSelectedMessages() {
    if (!activePeer || selectedMessageIds.size === 0) return;
    const msgs = getMessages(activePeer);
    msgs.forEach((m) => {
      if (selectedMessageIds.has(m.id)) {
        m.starred = !m.starred;
      }
    });
    selectedMessageIds.clear();
    updateSelectionToolbar();
    syncStateToServer();
    renderMessages(false);
  }

  function replyToSelectedMessage() {
    if (!activePeer || selectedMessageIds.size !== 1) return;
    const [msgId] = Array.from(selectedMessageIds);
    const msg = getMessages(activePeer).find((m) => m.id === msgId);
    selectedMessageIds.clear();
    updateSelectionToolbar();
    renderMessages(false);
    if (msg) setReplyTarget(msg);
  }

  function copySelectedMessages() {
    if (!activePeer || selectedMessageIds.size === 0) return;
    const msgs = getMessages(activePeer).filter((m) => selectedMessageIds.has(m.id));
    const textToCopy = msgs
      .map((m) => (m.type === 'text' ? m.text : m.fileName || `[${m.type}]`))
      .filter(Boolean)
      .join('\n');
    if (textToCopy && navigator.clipboard) {
      navigator.clipboard.writeText(textToCopy).catch(() => {});
    }
    selectedMessageIds.clear();
    updateSelectionToolbar();
    renderMessages(false);
  }

  function deleteSelectedMessages() {
    if (!activePeer || selectedMessageIds.size === 0) return;
    const msgs = getMessages(activePeer);
    state.messagesByPeer[activePeer] = msgs.filter((m) => !selectedMessageIds.has(m.id));
    selectedMessageIds.clear();
    updateSelectionToolbar();
    syncStateToServer();
    renderMessages(false);
    renderChatsTab();
    updateBadges();
  }

  function openDocumentViewer(msg) {
    activeDocForModal = msg;
    docViewTitle.textContent = msg.fileName || 'Document';
    if (msg.mediaUrl && msg.mediaUrl.startsWith('data:text')) {
      try {
        const base64Part = msg.mediaUrl.split(',')[1] || '';
        docViewContent.textContent = decodeURIComponent(escape(atob(base64Part)));
      } catch (_) {
        docViewContent.textContent = `File: ${msg.fileName || 'Document'}`;
      }
    } else {
      docViewContent.textContent = `File Name: ${msg.fileName || 'Document'}\nType: Document\nReady to save to device.`;
    }
    modalBackdrop.classList.remove('hidden');
    docViewModal.classList.remove('hidden');
  }

  function saveDocumentFile(msg) {
    if (!msg) return;
    const filename = msg.fileName || 'document.txt';
    const href = msg.mediaUrl || ('data:text/plain;charset=utf-8,' + encodeURIComponent(filename));
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  closeDocViewBtn.addEventListener('click', () => {
    docViewModal.classList.add('hidden');
    activeDocForModal = null;
    if (
      infoModal.classList.contains('hidden') &&
      editMsgModal.classList.contains('hidden') &&
      avatarCropModal.classList.contains('hidden') &&
      locationConfirmModal.classList.contains('hidden') &&
      forwardModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  });

  saveDocFromModalBtn.addEventListener('click', () => {
    if (activeDocForModal) saveDocumentFile(activeDocForModal);
  });

  function openForwardModal() {
    if (!activePeer || selectedMessageIds.size === 0) return;
    const me = normUser(currentUser.username);
    const peers = state.users
      .map((u) => normUser(u.username))
      .filter((uname) => uname && uname !== me && getRelationWith(uname) === 'accepted');

    if (peers.length === 0) {
      forwardTargetsList.innerHTML = `<div class="muted">No accepted chats</div>`;
    } else {
      forwardTargetsList.innerHTML = peers
        .map(
          (p) => `
          <div class="search-row">
            <span>${escapeHtml(getUserDisplayName(p))} <span class="muted">@${escapeHtml(p)}</span></span>
            <button type="button" class="small-solid-btn fwd-target-btn" data-fwd-peer="${escapeHtml(p)}">Send</button>
          </div>
        `
        )
        .join('');

      forwardTargetsList.querySelectorAll('.fwd-target-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          const destPeer = btn.dataset.fwdPeer;
          const sourceMsgs = getMessages(activePeer).filter((m) => selectedMessageIds.has(m.id));
          sourceMsgs.forEach((m) => {
            createMessageObject(destPeer, {
              type: m.type === 'call' ? 'text' : m.type,
              text: m.type === 'call' ? `${m.callSummary && m.callSummary.kind === 'video' ? 'Video call' : 'Voice call'}` : m.text,
              mediaUrl: m.mediaUrl || '',
              fileName: m.fileName || '',
              durationSec: m.durationSec || 0,
              location: m.location ? { ...m.location } : null
            });
          });
          selectedMessageIds.clear();
          updateSelectionToolbar();
          renderMessages(false);
          forwardModal.classList.add('hidden');
          modalBackdrop.classList.add('hidden');
        });
      });
    }

    modalBackdrop.classList.remove('hidden');
    forwardModal.classList.remove('hidden');
  }

  function openMessageInfoModal() {
    if (!activePeer || selectedMessageIds.size !== 1) return;
    const [msgId] = Array.from(selectedMessageIds);
    const msg = getMessages(activePeer).find((m) => m.id === msgId);
    if (!msg) return;

    infoModalBody.innerHTML = `
      <div class="info-row">
        <span class="info-label">Sender</span>
        <span class="info-val">@${escapeHtml(msg.sender)}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Sent</span>
        <span class="info-val">${formatDateTime12h(msg.sentAt)}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Delivered</span>
        <span class="info-val">${formatDateTime12h(msg.receivedAt)}</span>
      </div>
      <div class="info-row">
        <span class="info-label">Read</span>
        <span class="info-val">${formatDateTime12h(msg.readAt)}</span>
      </div>
    `;
    modalBackdrop.classList.remove('hidden');
    infoModal.classList.remove('hidden');
  }

  function closeInfoModal() {
    infoModal.classList.add('hidden');
    if (
      editMsgModal.classList.contains('hidden') &&
      avatarCropModal.classList.contains('hidden') &&
      docViewModal.classList.contains('hidden') &&
      locationConfirmModal.classList.contains('hidden') &&
      forwardModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  }

  function showReactionPopover(msgId, anchorEl) {
    reactionTargetMsgId = msgId;
    const row = document.getElementById('reaction-five-row');
    row.innerHTML = '';

    const fiveEmojis = state.customReactions.slice(0, 5);
    fiveEmojis.forEach((emo) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'react-choice-btn';
      btn.textContent = emo;
      btn.onclick = (ev) => {
        ev.stopPropagation();
        applyReactionToMessage(reactionTargetMsgId, emo);
        hideReactionPopover();
      };
      row.appendChild(btn);
    });

    const plusBtn = document.createElement('button');
    plusBtn.type = 'button';
    plusBtn.className = 'react-choice-btn react-plus-btn';
    plusBtn.title = 'Add';
    plusBtn.textContent = '+';
    plusBtn.onclick = (ev) => {
      ev.stopPropagation();
      const customBox = document.getElementById('custom-reaction-box');
      customBox.classList.toggle('hidden');
      customEmojiInput.focus();
    };
    row.appendChild(plusBtn);

    document.getElementById('custom-reaction-box').classList.add('hidden');
    reactionPopover.classList.remove('hidden');

    const rect = anchorEl.getBoundingClientRect();
    const top = Math.max(64, rect.top - 58);
    reactionPopover.style.top = top + 'px';
  }

  function hideReactionPopover() {
    reactionTargetMsgId = null;
    reactionPopover.classList.add('hidden');
    document.getElementById('custom-reaction-box').classList.add('hidden');
  }

  function applyReactionToMessage(msgId, emoji) {
    if (!activePeer || !msgId || !emoji || !currentUser) return;
    const msgs = getMessages(activePeer);
    const msg = msgs.find((m) => m.id === msgId);
    if (!msg) return;
    if (!Array.isArray(msg.reactions)) msg.reactions = [];

    const me = normUser(currentUser.username);
    const idx = msg.reactions.findIndex((r) => normUser(r.user) === me && r.emoji === emoji);
    if (idx >= 0) {
      msg.reactions.splice(idx, 1);
    } else {
      msg.reactions.push({ user: me, emoji });
    }
    renderMessages(false);
    syncStateToServer();

    socket.emit('message-reaction', {
      msgId,
      from: me,
      to: normUser(activePeer),
      emoji
    });
  }

  function buildWaveformBarsHtml(msgId) {
    const heights = [45, 75, 100, 60, 85, 40, 95, 70, 50, 88, 65, 92, 55, 78, 42, 84, 62, 72];
    return heights
      .map((h, i) => `<span class="voice-bar" data-wbar="${escapeHtml(msgId)}_${i}" style="height:${Math.max(25, Math.round(h * 0.18))}px;"></span>`)
      .join('');
  }

  function isNearBottom(el, threshold = 90) {
    if (!el) return true;
    return el.scrollHeight - el.scrollTop - el.clientHeight <= threshold;
  }

  function scrollMessagesToBottom(force = false) {
    if (!messagesListEl) return;
    if (!force && !isNearBottom(messagesListEl)) return;
    requestAnimationFrame(() => {
      messagesListEl.scrollTop = messagesListEl.scrollHeight;
    });
  }

  function renderMessages(shouldScrollBottom = false) {
    if (!activePeer) return;
    const prevScrollTop = messagesListEl.scrollTop;
    const wasNearBottom = isNearBottom(messagesListEl);
    const msgs = getMessages(activePeer);
    messagesListEl.innerHTML = '';

    for (const msg of msgs) {
      if (msg.type === 'system') continue;

      const isOutgoing = normUser(msg.sender) === normUser(currentUser.username);
      const isMarked = selectedMessageIds.has(msg.id);
      const senderUser = getUserObj(msg.sender);
      const senderLetter = (senderUser.displayName || msg.sender || 'U').slice(0, 1).toUpperCase();

      const bubble = document.createElement('div');
      bubble.className = [
        'msg-bubble',
        isOutgoing ? 'outgoing' : 'incoming',
        isMarked ? 'marked' : ''
      ].join(' ');
      bubble.dataset.msgId = msg.id;

      const replyQuoteHtml = msg.replyTo
        ? `<div class="msg-reply-quote"><strong>@${escapeHtml(msg.replyTo.sender)}</strong>: ${escapeHtml(msg.replyTo.snippet)}</div>`
        : '';

      const loadingOverlayHtml = msg.uploading && !msg.mediaUrl
        ? `<div class="media-loading-overlay"><div class="spinner-ring"></div><span>Sending...</span></div>`
        : '';

      let contentHtml = '';
      if (msg.type === 'text') {
        contentHtml = `<div class="msg-text">${formatRichTextHtml(msg.text)}</div>`;
      } else if (msg.type === 'image') {
        const tr = msg.mediaTransform || { scale: 1, rotate: 0 };
        const styleAttr = `transform: scale(${tr.scale || 1}) rotate(${tr.rotate || 0}deg);`;
        contentHtml = `
          <div class="media-frame-wrap">
            ${loadingOverlayHtml}
            ${msg.mediaUrl ? `<img class="msg-image" style="${styleAttr}" src="${msg.mediaUrl}" alt="${escapeHtml(msg.fileName || 'image')}" />` : ''}
          </div>
          ${msg.text ? `<div class="msg-text">${formatRichTextHtml(msg.text)}</div>` : ''}
        `;
      } else if (msg.type === 'video') {
        contentHtml = `
          <div class="media-frame-wrap">
            ${loadingOverlayHtml}
            ${msg.mediaUrl ? `<video class="msg-video" controls playsinline preload="metadata" src="${msg.mediaUrl}"></video>` : ''}
          </div>
          ${msg.text ? `<div class="msg-text">${formatRichTextHtml(msg.text)}</div>` : ''}
        `;
      } else if (msg.type === 'document') {
        contentHtml = `
          <div class="msg-doc">
            <div class="msg-doc-head">
              <span class="doc-badge">DOC</span>
              <span class="doc-name">${escapeHtml(msg.fileName || 'Document')}</span>
            </div>
            <div class="msg-doc-actions">
              <button type="button" class="doc-action-chip doc-view-btn">View</button>
              <button type="button" class="doc-action-chip doc-save-btn">Save</button>
            </div>
          </div>
        `;
      } else if (msg.type === 'audio') {
        const exactSec = Math.max(0, Math.round(Number(msg.durationSec) || 0));
        const durLabel = formatDuration(exactSec);
        const avatarInner = senderUser.avatarUrl
          ? `<img src="${senderUser.avatarUrl}" alt="${escapeHtml(senderLetter)}" />`
          : escapeHtml(senderLetter);

        contentHtml = `
          <div class="msg-audio-card">
            <div class="media-frame-wrap" style="margin-bottom:0;">
              ${loadingOverlayHtml}
              <div class="voice-note-row">
                <button type="button" class="voice-play-btn" title="Play">▶</button>
                <div class="voice-wave-wrap">
                  <div class="voice-bars">${buildWaveformBarsHtml(msg.id)}</div>
                  <div class="voice-meta-line">
                    <span class="audio-exact-dur" data-locked-sec="${exactSec}">${durLabel}</span>
                    <span>Voice</span>
                  </div>
                </div>
                <button type="button" class="voice-speed-btn" title="Speed">1x</button>
                <span class="voice-avatar-mini">${avatarInner}</span>
              </div>
              <audio class="hidden" preload="metadata" src="${msg.mediaUrl}"></audio>
            </div>
          </div>
        `;
      } else if (msg.type === 'location') {
        const modeLabel = formatLiveLocationEndTimeLabel(msg);
        const mapsUrl = `https://www.google.com/maps?q=${msg.location.lat},${msg.location.lng}`;
        contentHtml = `
          <div class="msg-loc-card">
            <div class="loc-rect-visual">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
              <span>${escapeHtml(modeLabel)}</span>
            </div>
            <div class="loc-card-footer">
              <strong>${msg.location.lat.toFixed(4)}, ${msg.location.lng.toFixed(4)}</strong>
              <span class="loc-open-link" data-maps-url="${escapeHtml(mapsUrl)}">Open Map</span>
            </div>
          </div>
        `;
      } else if (msg.type === 'call') {
        const cTitle = msg.callSummary && msg.callSummary.kind === 'video' ? 'Video call' : 'Voice call';
        const cState = (msg.callSummary && msg.callSummary.status) || 'Ended';
        contentHtml = `
          <div class="msg-loc">
            <strong>${escapeHtml(cTitle)}</strong>
            <span>${escapeHtml(cState)}</span>
          </div>
        `;
      }

      const reactionsHtml =
        Array.isArray(msg.reactions) && msg.reactions.length > 0
          ? `<div class="msg-reactions">${msg.reactions.map((r) => `<span class="chip">${r.emoji}</span>`).join('')}</div>`
          : '';

      const editedTag = msg.editedAt ? `<span class="edited-tag">Edited</span>` : '';
      const starBadge = msg.starred ? `<span class="star-tag">★</span>` : '';

      bubble.innerHTML = `
        ${replyQuoteHtml}
        ${contentHtml}
        <div class="msg-meta">
          ${editedTag}
          ${starBadge}
          <span class="msg-time">${formatTime12h(msg.sentAt)}</span>
          ${renderStatusTicks(msg)}
        </div>
        ${reactionsHtml}
      `;

      const playBtn = bubble.querySelector('.voice-play-btn');
      const speedBtn = bubble.querySelector('.voice-speed-btn');
      const audioEl = bubble.querySelector('audio');
      const durBadgeEl = bubble.querySelector('.audio-exact-dur');
      const waveBars = bubble.querySelectorAll('.voice-bar');

      if (playBtn && audioEl && durBadgeEl) {
        const lockedSec = Number(durBadgeEl.dataset.lockedSec) || 0;
        const lockedText = formatDuration(lockedSec);
        durBadgeEl.textContent = lockedText;

        const setWaveActive = (active) => {
          waveBars.forEach((bar, i) => {
            bar.classList.toggle('active-bar', active);
            bar.style.animationDelay = active ? `${(i % 6) * 0.08}s` : '0s';
          });
        };

        playBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          if (!audioEl.src) return;
          if (audioEl.paused) {
            document.querySelectorAll('.msg-audio-card audio').forEach((other) => {
              if (other !== audioEl && !other.paused) {
                other.pause();
                const parentCard = other.closest('.msg-audio-card');
                const ob = parentCard && parentCard.querySelector('.voice-play-btn');
                if (ob) ob.textContent = '▶';
                parentCard &&
                  parentCard.querySelectorAll('.voice-bar').forEach((b) => {
                    b.classList.remove('active-bar');
                    b.style.animationDelay = '0s';
                  });
              }
            });
            audioEl.play().catch(() => {});
            playBtn.textContent = '❚❚';
            setWaveActive(true);
          } else {
            audioEl.pause();
            playBtn.textContent = '▶';
            setWaveActive(false);
          }
        });

        audioEl.addEventListener('pause', () => {
          playBtn.textContent = '▶';
          setWaveActive(false);
        });

        audioEl.addEventListener('ended', () => {
          playBtn.textContent = '▶';
          durBadgeEl.textContent = lockedText;
          setWaveActive(false);
        });

        if (speedBtn) {
          let rateIdx = 0;
          const rates = [1, 1.5, 2];
          speedBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            rateIdx = (rateIdx + 1) % rates.length;
            const r = rates[rateIdx];
            audioEl.playbackRate = r;
            speedBtn.textContent = `${r}x`;
          });
        }
      }

      const viewDocBtn = bubble.querySelector('.doc-view-btn');
      if (viewDocBtn) {
        viewDocBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          openDocumentViewer(msg);
        });
      }

      const saveDocBtn = bubble.querySelector('.doc-save-btn');
      if (saveDocBtn) {
        saveDocBtn.addEventListener('click', (ev) => {
          ev.stopPropagation();
          saveDocumentFile(msg);
        });
      }

      bubble.querySelectorAll('.loc-open-link').forEach((linkEl) => {
        linkEl.addEventListener('click', (ev) => {
          ev.stopPropagation();
          const url = linkEl.dataset.mapsUrl;
          if (url) window.open(url, '_blank', 'noopener,noreferrer');
        });
      });

      let pressTimer = null;
      let longPressed = false;
      let swipeDirection = null;
      let startX = 0;
      let startY = 0;
      let lastTapTime = 0;

      const onDown = (e) => {
        startX = e.clientX;
        startY = e.clientY;
        longPressed = false;
        swipeDirection = null;
        bubble.style.transform = '';

        pressTimer = setTimeout(() => {
          if (!swipeDirection) {
            longPressed = true;
            toggleMessageMark(msg.id);
          }
        }, 420);
      };

      const onMove = (e) => {
        const dx = e.clientX - startX;
        const dy = Math.abs(e.clientY - startY);
        if (Math.abs(dx) > 12 && dy < 35) {
          if (pressTimer) {
            clearTimeout(pressTimer);
            pressTimer = null;
          }
          if (dx > 0) {
            const clampedX = Math.min(dx, 70);
            bubble.style.transform = `translateX(${clampedX}px)`;
            if (dx > 46) swipeDirection = 'right';
          } else {
            const clampedX = Math.max(dx, -70);
            bubble.style.transform = `translateX(${clampedX}px)`;
            if (dx < -46) swipeDirection = 'left';
          }
        }
      };

      const onUp = () => {
        if (pressTimer) {
          clearTimeout(pressTimer);
          pressTimer = null;
        }
        bubble.style.transform = '';
        if (swipeDirection === 'right') {
          setReplyTarget(msg);
        } else if (swipeDirection === 'left') {
          toggleMessageMark(msg.id);
        }
      };

      bubble.addEventListener('pointerdown', onDown);
      bubble.addEventListener('pointermove', onMove);
      bubble.addEventListener('pointerup', onUp);
      bubble.addEventListener('pointercancel', onUp);

      bubble.addEventListener('click', (e) => {
        if (e.target.closest('audio, video, button, .loc-open-link')) return;
        if (longPressed || swipeDirection) {
          longPressed = false;
          swipeDirection = null;
          return;
        }
        if (selectedMessageIds.size > 0) {
          toggleMessageMark(msg.id);
          return;
        }

        const now = Date.now();
        if (now - lastTapTime < 320) {
          lastTapTime = 0;
          showReactionPopover(msg.id, bubble);
        } else {
          lastTapTime = now;
        }
      });

      messagesListEl.appendChild(bubble);
    }

    if (shouldScrollBottom || wasNearBottom) {
      scrollMessagesToBottom(true);
    } else {
      messagesListEl.scrollTop = prevScrollTop;
    }
  }
  /* ---------------- [APP v6 - END]: MESSAGES, ACTIONS & RENDERING ---------------- */
  
  /* ---------------- [APP v6 - START]: TABS & EMOJI PICKER ---------------- */
  function renderChatsTab() {
    const me = normUser(currentUser.username);
    const peerSet = new Set();

    Object.keys(state.messagesByPeer).forEach((k) => {
      const clean = normUser(k);
      if (clean && clean !== me && getMessages(clean).length > 0) {
        peerSet.add(clean);
      }
    });

    state.users.forEach((u) => {
      const clean = normUser(u.username);
      if (clean && clean !== me && getRelationWith(clean) === 'accepted') {
        peerSet.add(clean);
      }
    });

    let acceptedPeers = Array.from(peerSet);
    acceptedPeers.sort((a, b) => {
      const msgsA = getMessages(a);
      const msgsB = getMessages(b);
      const timeA = msgsA.length ? (msgsA[msgsA.length - 1].sentAt || 0) : 0;
      const timeB = msgsB.length ? (msgsB[msgsB.length - 1].sentAt || 0) : 0;
      return timeB - timeA;
    });

    const searchQ = activeTab === 'chats' && !userSearchPanel.classList.contains('hidden')
      ? (userSearchInput.value || '').trim().toLowerCase()
      : '';
    if (searchQ) {
      acceptedPeers = acceptedPeers.filter((p) => {
        const disp = getUserDisplayName(p).toLowerCase();
        return p.includes(searchQ) || disp.includes(searchQ);
      });
    }

    if (activeChatFilter === 'unread') {
      acceptedPeers = acceptedPeers.filter((peer) => getUnreadCountForPeer(peer) > 0);
    }

    const filterBarHtml = `
      <div class="filter-chips">
        <button type="button" class="filter-chip ${activeChatFilter === 'all' ? 'active' : ''}" data-filter="all">All</button>
        <button type="button" class="filter-chip ${activeChatFilter === 'unread' ? 'active' : ''}" data-filter="unread">Unread</button>
      </div>
    `;

    const listHtml = acceptedPeers.length === 0
      ? `<div class="empty-state">No chats</div>`
      : acceptedPeers
          .map((peer) => {
            const u = getUserObj(peer);
            const msgs = getMessages(peer);
            const last = msgs[msgs.length - 1];
            const unread = getUnreadCountForPeer(peer);
            const isSelected = selectedListItems.has(`chat:${peer}`);
            const isMuted = Boolean(state.mutedPeers && state.mutedPeers[peer]);
            const isLocked = Boolean(state.lockedPeers && state.lockedPeers[peer]);
            const preview = isLocked
              ? 'Locked chat'
              : last
                ? last.type === 'text'
                  ? last.text
                  : last.type === 'call'
                    ? `${last.callSummary && last.callSummary.kind === 'video' ? 'Video call' : 'Voice call'}`
                    : `[${last.type}]`
                : '';
            const timeLabel = last ? formatTime12h(last.sentAt) : '';

            return `
              <div class="list-item ${isSelected ? 'item-selected' : ''}" data-chat-peer="${escapeHtml(peer)}">
                ${renderAvatarHtml(u, 'avatar-circle')}
                <div class="item-body">
                  <div class="item-top-line">
                    <span class="item-title">${escapeHtml(u.displayName)} <span class="muted">@${escapeHtml(peer)}</span> ${isLocked ? '<span class="muted">• Locked</span>' : ''} ${isMuted ? '<span class="muted">• Muted</span>' : ''}</span>
                    <span class="item-time">${escapeHtml(timeLabel)}</span>
                  </div>
                  <div class="item-sub">${escapeHtml(preview)}</div>
                </div>
                ${unread > 0 ? `<span class="row-unread-badge">${unread}</span>` : ''}
              </div>
            `;
          })
          .join('');

    tabViews.chats.innerHTML = filterBarHtml + listHtml;

    tabViews.chats.querySelectorAll('.filter-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeChatFilter = chip.dataset.filter;
        renderChatsTab();
      });
    });

    tabViews.chats.querySelectorAll('[data-chat-peer]').forEach((el) => {
      const peer = el.dataset.chatPeer;
      bindLongPressListItem(el, 'chat', peer, () => openChatWith(peer, true));
    });
  }

  function renderUpdateTab() {
    const me = normUser(currentUser.username);
    const related = state.requests
      .filter((r) => normUser(r.from) === me || normUser(r.to) === me)
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

    if (related.length === 0) {
      tabViews.update.innerHTML = `<div class="empty-state">No requests</div>`;
      return;
    }

    tabViews.update.innerHTML = related
      .map((req) => {
        const isIncoming = normUser(req.to) === me;
        const otherUser = isIncoming ? normUser(req.from) : normUser(req.to);
        const u = getUserObj(otherUser);
        const isSelected = selectedListItems.has(`request:${req.id}`);

        let actionHtml = '';
        if (req.status === 'accepted') {
          actionHtml = `<button type="button" class="pill-btn" data-open-chat="${escapeHtml(otherUser)}">Open Chat</button>`;
        } else if (isIncoming) {
          actionHtml = `
            <button type="button" class="pill-btn accept-req-btn"
              data-accept-id="${escapeHtml(req.id)}"
              data-accept-from="${escapeHtml(req.from)}"
              data-accept-to="${escapeHtml(req.to)}">Accept</button>
          `;
        } else {
          actionHtml = `<span class="badge-muted">Requested</span>`;
        }

        return `
          <div class="list-item ${isSelected ? 'item-selected' : ''}" data-req-id-item="${escapeHtml(req.id)}">
            ${renderAvatarHtml(u, 'avatar-circle')}
            <div class="item-body">
              <div class="item-title">${escapeHtml(u.displayName)} <span class="muted">@${escapeHtml(otherUser)}</span></div>
              <div class="item-sub">${escapeHtml(formatTime12h(req.createdAt))}</div>
            </div>
            ${actionHtml}
          </div>
        `;
      })
      .join('');

    tabViews.update.querySelectorAll('[data-req-id-item]').forEach((el) => {
      bindLongPressListItem(el, 'request', el.dataset.reqIdItem, null);
    });

    tabViews.update.querySelectorAll('.accept-req-btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        acceptRequest(btn.dataset.acceptId, btn.dataset.acceptFrom, btn.dataset.acceptTo);
      });
    });

    tabViews.update.querySelectorAll('[data-open-chat]').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        openChatWith(btn.dataset.openChat, true);
      });
    });
  }

  function renderCallsTab() {
    const me = normUser(currentUser.username);
    const acceptedPeers = state.users
      .map((u) => normUser(u.username))
      .filter((uname) => uname && uname !== me && getRelationWith(uname) === 'accepted');

    const reversedEntries = state.calls
      .map((c, idx) => ({ c, idx }))
      .reverse();

    const logsHtml = reversedEntries.length === 0
      ? `<div class="empty-state">No calls</div>`
      : reversedEntries
          .map(({ c, idx }) => {
            const isSelected = selectedListItems.has(`call:${idx}`);
            return `
              <div class="list-item ${isSelected ? 'item-selected' : ''}" data-call-idx="${idx}">
                ${renderAvatarHtml(c.peer, 'avatar-circle')}
                <div class="item-body">
                  <div class="item-title">${escapeHtml(getUserDisplayName(c.peer))} <span class="muted">@${escapeHtml(c.peer)}</span></div>
                  <div class="item-sub">${escapeHtml((c.kind === 'video' ? 'Video call' : 'Voice call') + ' • ' + (c.status || ''))} • ${escapeHtml(formatTime12h(c.at))}</div>
                </div>
                <button type="button" class="pill-btn recall-btn" data-recall-peer="${escapeHtml(c.peer)}" data-recall-kind="${escapeHtml(c.kind || 'voice')}">Call</button>
              </div>
            `;
          })
          .join('');

    const quickDialHtml = acceptedPeers.length
      ? `
        <div class="info-card" style="margin-bottom:12px;">
          ${acceptedPeers.map((p) => `
            <div class="search-row">
              <span>${escapeHtml(getUserDisplayName(p))} <span class="muted">@${escapeHtml(p)}</span></span>
              <div style="display:flex;gap:6px;">
                <button type="button" class="small-outline-btn quick-call-btn" data-peer="${escapeHtml(p)}" data-kind="voice">Voice</button>
                <button type="button" class="pill-btn quick-call-btn" data-peer="${escapeHtml(p)}" data-kind="video">Video</button>
              </div>
            </div>
          `).join('')}
        </div>
      `
      : '';

    tabViews.calls.innerHTML = quickDialHtml + logsHtml;

    tabViews.calls.querySelectorAll('[data-call-idx]').forEach((el) => {
      bindLongPressListItem(el, 'call', el.dataset.callIdx, null);
    });

    tabViews.calls.querySelectorAll('.quick-call-btn, .recall-btn').forEach((btn) => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const peer = btn.dataset.peer || btn.dataset.recallPeer;
        const kind = btn.dataset.kind || btn.dataset.recallKind || 'voice';
        startOutgoingCall(peer, kind);
      });
    });
  }

  function renderProfileTab() {
    const me = normUser(currentUser.username);
    const u = getUserObj(me);
    const meta = state.profileMeta || {};

    tabViews.profile.innerHTML = `
      <div class="info-card">
        <div class="profile-hero">
          ${renderAvatarHtml(u, 'avatar-lg')}
          <button type="button" id="set-profile-photo-btn" class="small-outline-btn">Change Profile Picture</button>
        </div>

        <div class="field" style="margin-bottom:4px;">
          <label for="prof-name-input">Name</label>
          <input id="prof-name-input" type="text" value="${escapeHtml(currentUser.displayName)}" />
        </div>

        <div class="field" style="margin-bottom:4px;">
          <label for="prof-about-input">About</label>
          <input id="prof-about-input" type="text" value="${escapeHtml(meta.about || 'Available on CorePulse')}" />
        </div>

        <div class="field" style="margin-bottom:4px;">
          <label for="edit-username-input">Username</label>
          <input id="edit-username-input" type="text" value="${escapeHtml(me)}" autocomplete="off" />
        </div>

        <div class="field" style="margin-bottom:4px;">
          <label for="prof-phone-input">Phone</label>
          <input id="prof-phone-input" type="text" value="${escapeHtml(meta.phone || '')}" placeholder="Phone number" />
        </div>

        <div class="field" style="margin-bottom:6px;">
          <label for="prof-link-input">Link</label>
          <input id="prof-link-input" type="text" value="${escapeHtml(meta.link || `corepulse.chat/@${me}`)}" />
        </div>

        <button type="button" id="save-profile-details-btn" class="btn-primary">Save Profile</button>

        <div class="profile-section">
          <div class="profile-row" id="prof-open-settings"><span>Settings</span><span class="muted">›</span></div>
        </div>

        <button type="button" id="profile-logout-btn" class="btn-danger-red">Logout</button>
      </div>
    `;

    document.getElementById('set-profile-photo-btn').addEventListener('click', () => avatarPhotoInput.click());

    document.getElementById('save-profile-details-btn').addEventListener('click', () => {
      const nextName = document.getElementById('prof-name-input').value.trim() || currentUser.displayName;
      const nextAbout = document.getElementById('prof-about-input').value.trim();
      const nextU = normUser(document.getElementById('edit-username-input').value) || me;
      const nextPhone = document.getElementById('prof-phone-input').value.trim();
      const nextLink = document.getElementById('prof-link-input').value.trim();

      const oldAvatar = getUserObj(me).avatarUrl || '';
      currentUser.displayName = nextName;
      currentUser.username = nextU;
      state.profileMeta = { about: nextAbout, phone: nextPhone, link: nextLink };
      ensureUserExists(nextU, nextName, oldAvatar);

      topSubEl.textContent = `@${nextU}`;
      socket.emit('register-user', {
        username: nextU,
        displayName: nextName,
        avatarUrl: oldAvatar,
        sessionId,
        showOnline: state.settings.showOnline
      });
      syncStateToServer();
      renderAll();
    });

    document.getElementById('prof-open-settings').addEventListener('click', () => openSettingsDrawer(null));
    document.getElementById('profile-logout-btn').addEventListener('click', () => logoutUser(true));
  }

  function updateAvatarCropPreview() {
    const s = Number(avatarZoomRange.value) || 1;
    const x = Number(avatarXRange.value) || 0;
    const y = Number(avatarYRange.value) || 0;
    pendingAvatarTransform = { scale: s, x, y };
    avatarCropImg.style.transform = `translate(${x}px, ${y}px) scale(${s})`;
  }

  avatarZoomRange.addEventListener('input', updateAvatarCropPreview);
  avatarXRange.addEventListener('input', updateAvatarCropPreview);
  avatarYRange.addEventListener('input', updateAvatarCropPreview);

  function closeAvatarCropModal() {
    avatarCropModal.classList.add('hidden');
    pendingAvatarRawData = '';
    if (
      infoModal.classList.contains('hidden') &&
      editMsgModal.classList.contains('hidden') &&
      docViewModal.classList.contains('hidden') &&
      locationConfirmModal.classList.contains('hidden') &&
      forwardModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  }

  closeAvatarCropBtn.addEventListener('click', closeAvatarCropModal);
  cancelAvatarCropBtn.addEventListener('click', closeAvatarCropModal);

  applyAvatarCropBtn.addEventListener('click', () => {
    if (!pendingAvatarRawData || !currentUser) return;
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = 256;
      canvas.height = 256;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, 256, 256);

      const { scale, x, y } = pendingAvatarTransform;
      const drawW = 256 * scale;
      const drawH = 256 * scale;
      const dx = (256 - drawW) / 2 + x * 1.4;
      const dy = (256 - drawH) / 2 + y * 1.4;
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const finalDataUrl = canvas.toDataURL('image/jpeg', 0.85);
      const me = normUser(currentUser.username);
      ensureUserExists(me, currentUser.displayName, finalDataUrl);
      closeAvatarCropModal();
      renderAll();
      syncStateToServer();
      socket.emit('update-profile-sync', {
        username: me,
        displayName: currentUser.displayName,
        avatarUrl: finalDataUrl,
        showOnline: state.settings.showOnline
      });
    };
    img.src = pendingAvatarRawData;
  });

  avatarPhotoInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file || !currentUser) return;
    const reader = new FileReader();
    reader.onload = () => {
      pendingAvatarRawData = reader.result;
      avatarZoomRange.value = '1';
      avatarXRange.value = '0';
      avatarYRange.value = '0';
      pendingAvatarTransform = { scale: 1, x: 0, y: 0 };
      avatarCropImg.src = pendingAvatarRawData;
      avatarCropImg.style.transform = 'translate(0px, 0px) scale(1)';
      modalBackdrop.classList.remove('hidden');
      avatarCropModal.classList.remove('hidden');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  function switchTab(tabName, pushHistory = true) {
    if (!tabViews[tabName]) return;
    selectedListItems.clear();
    updateListSelectionBar();
    userSearchPanel.classList.add('hidden');
    activeTab = tabName;

    if (pushHistory && navHistory[navHistory.length - 1] !== tabName) {
      navHistory.push(tabName);
      try {
        history.pushState({ cpTab: tabName }, '');
      } catch (_) {}
    }

    Object.keys(tabViews).forEach((k) => {
      tabViews[k].classList.toggle('active', k === tabName);
    });
    document.querySelectorAll('.bottom-col-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });

    const titles = {
      chats: 'Chats',
      update: 'Requests',
      calls: 'Calls',
      profile: 'Profile'
    };
    topTitleEl.textContent = titles[tabName] || 'Chats';
    topSubEl.textContent = `@${normUser(currentUser.username)}`;
    topOnlineIndicator.classList.toggle('hidden', !(state.settings && state.settings.showOnline !== false));
    renderAll();
  }

  function renderAll() {
    if (!currentUser) return;
    renderChatsTab();
    renderUpdateTab();
    renderCallsTab();
    renderProfileTab();
    updateBadges();
  }

  if (emojiCategoryTabs) {
    emojiCategoryTabs.querySelectorAll('.emoji-cat-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeEmojiCategory = btn.dataset.cat;
        emojiCategoryTabs.querySelectorAll('.emoji-cat-btn').forEach((b) => {
          b.classList.toggle('active', b.dataset.cat === activeEmojiCategory);
        });
        renderEmojiGrid();
      });
    });
  }

  function renderEmojiGrid() {
    const baseList = EMOJI_CATEGORIES[activeEmojiCategory] || EMOJI_CATEGORIES.smileys;
    const filter = (emojiSearchInput.value || '').trim().toLowerCase();
    const list = filter ? baseList.filter((e) => e.includes(filter)) : baseList;

    emojiGridEl.innerHTML = '';
    list.forEach((emo) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emoji-item-btn';
      btn.textContent = emo;
      btn.onclick = () => {
        messageInput.value += emo;
        messageInput.focus();
        updateComposerActionState();
      };
      emojiGridEl.appendChild(btn);
    });
  }
  /* ---------------- [APP v6 - END]: TABS & EMOJI PICKER ---------------- */

  /* ---------------- [APP v6 - START]: AUDIO RECORDING, LOCATION & LOGIN ---------------- */
  async function startAudioRecording() {
    if (isRecording) return;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      audioChunks = [];
      mediaRecorder = new MediaRecorder(stream);
      mediaRecorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) audioChunks.push(e.data);
      };
      mediaRecorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
      };
      mediaRecorder.start();
    } catch (_) {
      mediaRecorder = null;
    }

    isRecording = true;
    recordStartTime = Date.now();
    audioTimerEl.textContent = '00:00';
    audioModeLabel.textContent = 'Recording';
    micBtn.classList.add('recording-active');
    lockedAudioBar.classList.remove('hidden');

    clearInterval(recordTimerInterval);
    recordTimerInterval = setInterval(() => {
      const sec = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
      audioTimerEl.textContent = formatDuration(sec);
    }, 200);
  }

  function stopAudioRecording(shouldSend) {
    clearTimeout(holdTimer);
    holdTimer = null;

    if (!isRecording) return;
    const elapsedSec = Math.max(1, Math.round((Date.now() - recordStartTime) / 1000));
    isRecording = false;
    isAudioLocked = false;
    clearInterval(recordTimerInterval);
    micBtn.classList.remove('recording-active');
    lockedAudioBar.classList.add('hidden');
    updateComposerActionState();

    if (!shouldSend || !activePeer) {
      if (mediaRecorder && mediaRecorder.state !== 'inactive') {
        mediaRecorder.stop();
      }
      return;
    }

    const targetPeer = activePeer;
    const pendingMsg = createMessageObject(targetPeer, {
      type: 'audio',
      mediaUrl: '',
      fileName: 'audio.webm',
      durationSec: elapsedSec,
      uploading: true
    });

    const finalizeAudio = (dataUrl) => {
      pendingMsg.mediaUrl = dataUrl || '';
      pendingMsg.durationSec = elapsedSec;
      pendingMsg.uploading = false;
      renderMessages(false);
      syncStateToServer();
      socket.emit('send-message', {
        ...pendingMsg,
        from: normUser(currentUser.username),
        to: normUser(targetPeer)
      });
    };

    if (mediaRecorder && mediaRecorder.state !== 'inactive') {
      mediaRecorder.onstop = () => {
        const blob = new Blob(audioChunks, { type: mediaRecorder.mimeType || 'audio/webm' });
        const reader = new FileReader();
        reader.onload = () => finalizeAudio(reader.result);
        reader.readAsDataURL(blob);
      };
      mediaRecorder.stop();
    } else {
      finalizeAudio('');
    }
  }

  function openLocationConfirmModal(mode) {
    if (!activePeer || !navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        pendingLocation = {
          mode,
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          startedAt: Date.now()
        };
        selectedLiveMinutes = 15;
        locConfirmModeText.textContent = mode === 'live' ? 'Live Location' : 'Current Location';
        locConfirmCoords.textContent = `${pendingLocation.lat.toFixed(6)}, ${pendingLocation.lng.toFixed(6)}`;

        if (mode === 'live') {
          liveTimerSelector.classList.remove('hidden');
          liveTimerSelector.querySelectorAll('.live-timer-chip').forEach((chip, idx) => {
            chip.classList.toggle('active', idx === 0);
          });
        } else {
          liveTimerSelector.classList.add('hidden');
        }

        modalBackdrop.classList.remove('hidden');
        locationConfirmModal.classList.remove('hidden');
      },
      () => {},
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  liveTimerSelector.querySelectorAll('.live-timer-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      selectedLiveMinutes = Number(chip.dataset.minutes) || 15;
      liveTimerSelector.querySelectorAll('.live-timer-chip').forEach((c) => {
        c.classList.toggle('active', c === chip);
      });
    });
  });

  cancelLocConfirmBtn.addEventListener('click', () => {
    pendingLocation = null;
    locationConfirmModal.classList.add('hidden');
    if (
      infoModal.classList.contains('hidden') &&
      editMsgModal.classList.contains('hidden') &&
      avatarCropModal.classList.contains('hidden') &&
      docViewModal.classList.contains('hidden') &&
      forwardModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  });

  sendLocConfirmBtn.addEventListener('click', () => {
    if (!pendingLocation || !activePeer) return;
    const startedAt = pendingLocation.startedAt || Date.now();
    const durationMinutes = pendingLocation.mode === 'live' ? selectedLiveMinutes : null;
    const locToSend = {
      ...pendingLocation,
      startedAt,
      durationMinutes,
      endsAt: durationMinutes ? startedAt + durationMinutes * 60 * 1000 : null
    };
    const targetPeerForLive = activePeer;
    pendingLocation = null;
    locationConfirmModal.classList.add('hidden');
    modalBackdrop.classList.add('hidden');

    createMessageObject(targetPeerForLive, {
      type: 'location',
      location: locToSend
    });

    if (locToSend.mode === 'live' && navigator.geolocation) {
      if (liveLocationWatchId !== null) {
        navigator.geolocation.clearWatch(liveLocationWatchId);
        liveLocationWatchId = null;
      }
      clearTimeout(liveLocationExpiryTimer);

      liveLocationWatchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (currentUser && targetPeerForLive) {
            socket.emit('live-location-update', {
              from: currentUser.username,
              to: targetPeerForLive,
              lat: pos.coords.latitude,
              lng: pos.coords.longitude
            });
          }
        },
        () => {},
        { enableHighAccuracy: true, maximumAge: 0 }
      );

      liveLocationExpiryTimer = setTimeout(() => {
        if (liveLocationWatchId !== null) {
          navigator.geolocation.clearWatch(liveLocationWatchId);
          liveLocationWatchId = null;
        }
      }, locToSend.durationMinutes * 60 * 1000);
    }
  });

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function logoutUser(explicitLogout = true) {
    cleanupCallMediaAndOverlay();
    currentUser = null;
    activePeer = null;
    if (explicitLogout) {
      sessionId = '';
      fetch('/api/session/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
    }
    utilityDrawer.classList.add('hidden');
    conversationDrawer.classList.remove('open');
    chatScreen.classList.remove('active');
    loginScreen.classList.add('active');
  }

  function enterApp(userObj, serverState = null, sid = '') {
    currentUser = {
      username: normUser(userObj.username),
      displayName: (userObj.displayName || normUser(userObj.username)).trim()
    };
    if (sid) sessionId = sid;
    if (serverState) mergeServerState(serverState);

    if ('Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    loginScreen.classList.remove('active');
    chatScreen.classList.add('active');
    ensureUserExists(currentUser.username, currentUser.displayName);
    applyAccessibilityAndTheme();
    switchTab('chats', false);

    socket.emit('register-user', {
      username: currentUser.username,
      displayName: currentUser.displayName,
      avatarUrl: getUserObj(currentUser.username).avatarUrl || '',
      sessionId,
      showOnline: state.settings.showOnline
    }, (serverData) => {
      if (serverData && serverData.state) {
        mergeServerState(serverData.state);
        ensureUserExists(currentUser.username, currentUser.displayName);
        applyAccessibilityAndTheme();
        renderAll();
        if (activePeer) renderMessages(false);
      }
    });
  }

  fetch('/api/session', { credentials: 'include' })
    .then((r) => r.json())
    .then((data) => {
      if (data && data.authenticated && data.username) {
        enterApp(
          { username: data.username, displayName: data.displayName || data.username },
          data.state || null,
          data.sessionId || ''
        );
      }
    })
    .catch(() => {});

  loginForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawU = normUser(usernameInput.value);
    const rawD = displayNameInput.value.trim() || rawU;
    if (!rawU) return;

    fetch('/api/session', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ username: rawU, displayName: rawD })
    })
      .then((r) => r.json())
      .then((res) => {
        enterApp(
          { username: rawU, displayName: rawD },
          res && res.state ? res.state : null,
          res && res.sessionId ? res.sessionId : ''
        );
      })
      .catch(() => {
        enterApp({ username: rawU, displayName: rawD });
      });
  });
  /* ---------------- [APP v6 - END]: AUDIO RECORDING, LOCATION & LOGIN ---------------- */

  /* ---------------- [APP v6 - START]: EVENT LISTENERS & SOCKETS ---------------- */
  globalBackBtn.addEventListener('click', handleStepBack);
  topReqAlertBtn.addEventListener('click', () => switchTab('update', true));
  clearListSelectionBtn.addEventListener('click', clearListSelection);
  deleteSelectedListBtn.addEventListener('click', deleteSelectedListItems);

  searchBtn.addEventListener('click', () => {
    userSearchPanel.classList.toggle('hidden');
    if (!userSearchPanel.classList.contains('hidden')) {
      userSearchInput.value = '';
      verifiedAvailableUser = null;
      directRequestBtn.disabled = true;
      userSearchStatus.classList.add('hidden');
      userSearchResults.innerHTML = '';

      if (activeTab === 'update') {
        userSearchInput.placeholder = 'Search registered username';
        checkUserBtn.classList.remove('hidden');
        directRequestBtn.classList.remove('hidden');
      } else {
        userSearchInput.placeholder = 'Search chats';
        checkUserBtn.classList.add('hidden');
        directRequestBtn.classList.add('hidden');
      }
      userSearchInput.focus();
    } else if (activeTab === 'chats') {
      renderChatsTab();
    }
  });

  userSearchInput.addEventListener('input', handleSearchInputChange);
  checkUserBtn.addEventListener('click', runUserSearchCheck);
  directRequestBtn.addEventListener('click', () => {
    if (verifiedAvailableUser) sendRequestTo(verifiedAvailableUser);
  });

  moreDotsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    moreMenu.classList.toggle('hidden');
  });

  document.getElementById('menu-starred-btn').addEventListener('click', () => {
    moreMenu.classList.add('hidden');
    openStarredDrawer();
  });

  document.getElementById('menu-read-all-btn').addEventListener('click', () => {
    moreMenu.classList.add('hidden');
    markAllMessagesRead();
  });

  document.getElementById('menu-settings-btn').addEventListener('click', () => {
    moreMenu.classList.add('hidden');
    openSettingsDrawer(null);
  });

  closeUtilityDrawerBtn.addEventListener('click', () => {
    utilityDrawer.classList.add('hidden');
  });

  document.querySelectorAll('.bottom-col-btn').forEach((btn) => {
    btn.addEventListener('click', (ev) => {
      ev.preventDefault();
      switchTab(btn.dataset.tab, true);
    });
  });

  backToListBtn.addEventListener('click', closeChatDrawer);
  peerHeaderTrigger.addEventListener('click', openPeerInfoDrawer);
  peerAvatarSmall.addEventListener('click', openPeerInfoDrawer);
  headerVideoCallBtn.addEventListener('click', () => {
    if (activePeer) startOutgoingCall(activePeer, 'video');
  });
  headerVoiceCallBtn.addEventListener('click', () => {
    if (activePeer) startOutgoingCall(activePeer, 'voice');
  });
  openPeerInfoBtn.addEventListener('click', () => {
    if (activePeer) openChatMediaViewer(activePeer);
  });
  closePeerInfoBtn.addEventListener('click', () => peerInfoDrawer.classList.add('hidden'));
  cancelReplyBtn.addEventListener('click', clearReplyTarget);

  callMinimizeBtn.addEventListener('click', () => callOverlay.classList.add('hidden'));
  attendCallBtn.addEventListener('click', attendIncomingCall);
  cutIncomingCallBtn.addEventListener('click', rejectIncomingCall);
  endCallBtn.addEventListener('click', () => endCallSession(true));

  noAnsCancelBtn.addEventListener('click', () => cleanupCallMediaAndOverlay());
  noAnsVoiceBtn.addEventListener('click', () => {
    const target = callPeer;
    cleanupCallMediaAndOverlay();
    if (target) {
      openChatWith(target, true);
      startAudioRecording();
    }
  });
  noAnsRetryBtn.addEventListener('click', () => {
    const target = callPeer;
    const kind = callKind;
    cleanupCallMediaAndOverlay();
    if (target) startOutgoingCall(target, kind);
  });

  toggleMuteBtn.addEventListener('click', () => {
    isMuted = !isMuted;
    if (localStream) {
      localStream.getAudioTracks().forEach((t) => {
        t.enabled = !isMuted;
      });
    }
    syncVideoStageUI();
  });

  toggleSpeakerBtn.addEventListener('click', async () => {
    isSpeakerOn = !isSpeakerOn;
    await applyAudioOutputRouting();
    syncVideoStageUI();
  });

  toggleVideoBtn.addEventListener('click', async () => {
    isVideoEnabled = !isVideoEnabled;
    if (isVideoEnabled) {
      callKind = 'video';
      isSpeakerOn = true;
      if (!localStream) {
        try {
          localStream = await navigator.mediaDevices.getUserMedia({
            audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 },
            video: { width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 }, frameRate: { ideal: 20, max: 24 }, facingMode: 'user' }
          });
          localVideoEl.srcObject = localStream;
          localVideoEl.play().catch(() => {});
          if (pc) {
            localStream.getTracks().forEach((tr) => pc.addTrack(tr, localStream));
          }
        } catch (_) {
          isVideoEnabled = false;
        }
      } else {
        let vTracks = localStream.getVideoTracks();
        if (vTracks.length === 0) {
          try {
            const vStream = await navigator.mediaDevices.getUserMedia({
              video: { width: { ideal: 640, max: 640 }, height: { ideal: 480, max: 480 }, frameRate: { ideal: 20, max: 24 }, facingMode: 'user' }
            });
            vTracks = vStream.getVideoTracks();
            vTracks.forEach((vt) => {
              localStream.addTrack(vt);
              if (pc) pc.addTrack(vt, localStream);
            });
          } catch (_) {
            isVideoEnabled = false;
          }
        } else {
          vTracks.forEach((t) => {
            t.enabled = true;
          });
        }
        localVideoEl.srcObject = localStream;
        localVideoEl.play().catch(() => {});
      }
      if (pc && callPeer) {
        try {
          const renegotiateOffer = await pc.createOffer();
          await pc.setLocalDescription(renegotiateOffer);
          socket.emit('call-offer', {
            from: normUser(currentUser.username),
            fromName: currentUser.displayName,
            to: callPeer,
            kind: 'video',
            offer: renegotiateOffer
          });
        } catch (_) {}
      }
    } else if (localStream) {
      localStream.getVideoTracks().forEach((tr) => {
        tr.enabled = false;
      });
    }
    await applyAudioOutputRouting();
    syncVideoStageUI();
  });

  clearSelectionBtn.addEventListener('click', () => {
    selectedMessageIds.clear();
    updateSelectionToolbar();
    renderMessages(false);
  });
  if (starSelectedMsgsBtn) starSelectedMsgsBtn.addEventListener('click', starSelectedMessages);
  if (editSelectedMsgBtn) editSelectedMsgBtn.addEventListener('click', openEditMessageModal);
  if (replySelectedMsgBtn) replySelectedMsgBtn.addEventListener('click', replyToSelectedMessage);
  if (copySelectedMsgsBtn) copySelectedMsgsBtn.addEventListener('click', copySelectedMessages);
  if (deleteSelectedMsgsBtn) deleteSelectedMsgsBtn.addEventListener('click', deleteSelectedMessages);
  if (selectedMsgInfoBtn) selectedMsgInfoBtn.addEventListener('click', openMessageInfoModal);
  if (forwardSelectedMsgsBtn) forwardSelectedMsgsBtn.addEventListener('click', openForwardModal);
  closeInfoModalBtn.addEventListener('click', closeInfoModal);
  closeForwardModalBtn.addEventListener('click', () => {
    forwardModal.classList.add('hidden');
    if (
      infoModal.classList.contains('hidden') &&
      editMsgModal.classList.contains('hidden') &&
      avatarCropModal.classList.contains('hidden') &&
      docViewModal.classList.contains('hidden') &&
      locationConfirmModal.classList.contains('hidden')
    ) {
      modalBackdrop.classList.add('hidden');
    }
  });

  emojiBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    attachMenuPanel.classList.add('hidden');
    emojiPickerPanel.classList.toggle('hidden');
    if (!emojiPickerPanel.classList.contains('hidden')) {
      renderEmojiGrid();
    }
  });

  emojiSearchInput.addEventListener('input', renderEmojiGrid);

  attachBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    emojiPickerPanel.classList.add('hidden');
    attachMenuPanel.classList.toggle('hidden');
  });

  document.getElementById('att-gallery-btn').addEventListener('click', () => {
    attachMenuPanel.classList.add('hidden');
    galleryInput.click();
  });

  galleryInput.addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file || !activePeer) return;
    const targetPeer = activePeer;
    const caption = messageInput.value.trim();
    messageInput.value = '';
    updateComposerActionState();

    const pendingImg = createMessageObject(targetPeer, {
      type: 'image',
      mediaUrl: '',
      fileName: file.name,
      text: caption,
      uploading: true
    });

    const dataUrl = await compressImageFileToDataUrl(file);
    pendingImg.mediaUrl = dataUrl || '';
    pendingImg.uploading = false;
    renderMessages(false);
    syncStateToServer();
    socket.emit('send-message', {
      ...pendingImg,
      from: normUser(currentUser.username),
      to: normUser(targetPeer)
    });
    e.target.value = '';
  });

  document.getElementById('att-video-btn').addEventListener('click', () => {
    attachMenuPanel.classList.add('hidden');
    videoInput.click();
  });

  // ---------------- [VIDEO UPLOAD & SOCKETS v8 - START] ----------------
  videoInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file || !activePeer || !currentUser) return;

    const targetPeer = activePeer;
    const caption = messageInput.value.trim();
    messageInput.value = '';
    updateComposerActionState();

    const maxBytes = 35 * 1024 * 1024;
    if (file.size > maxBytes) {
      e.target.value = '';
      return;
    }

    const localBlobUrl = URL.createObjectURL(file);
    const pendingVid = createMessageObject(targetPeer, {
      type: 'video',
      mediaUrl: localBlobUrl,
      fileName: file.name,
      text: caption,
      uploading: true
    });

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      if (!dataUrl) {
        pendingVid.uploading = false;
        renderMessages(false);
        return;
      }
      pendingVid.mediaUrl = dataUrl;
      pendingVid.uploading = false;
      renderMessages(false);
      syncStateToServer();
      socket.emit('send-message', {
        ...pendingVid,
        from: normUser(currentUser.username),
        to: normUser(targetPeer)
      });
      setTimeout(() => {
        try { URL.revokeObjectURL(localBlobUrl); } catch (_) {}
      }, 15000);
    };
    reader.onerror = () => {
      pendingVid.uploading = false;
      renderMessages(false);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  document.getElementById('att-doc-btn').addEventListener('click', () => {
    attachMenuPanel.classList.add('hidden');
    docInput.click();
  });

  docInput.addEventListener('change', (e) => {
    const file = e.target.files[0];
    if (!file || !activePeer) return;
    const reader = new FileReader();
    reader.onload = () => {
      createMessageObject(activePeer, {
        type: 'document',
        mediaUrl: reader.result || '',
        fileName: file.name
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  });

  document.getElementById('att-current-loc-btn').addEventListener('click', () => {
    attachMenuPanel.classList.add('hidden');
    openLocationConfirmModal('current');
  });

  document.getElementById('att-live-loc-btn').addEventListener('click', () => {
    attachMenuPanel.classList.add('hidden');
    openLocationConfirmModal('live');
  });

  document.getElementById('save-custom-reaction-btn').addEventListener('click', () => {
    const val = (customEmojiInput.value || '').trim();
    if (!val) return;
    if (state.customReactions.length >= 6) {
      state.customReactions[5] = val;
    } else {
      state.customReactions.push(val);
    }
    customEmojiInput.value = '';
    if (reactionTargetMsgId) {
      applyReactionToMessage(reactionTargetMsgId, val);
    }
    syncStateToServer();
    hideReactionPopover();
  });

  messageInput.addEventListener('input', updateComposerActionState);

  sendTextBtn.addEventListener('click', () => {
    const txt = messageInput.value.trim();
    if (!txt || !activePeer) return;
    createMessageObject(activePeer, { type: 'text', text: txt });
    messageInput.value = '';
    updateComposerActionState();
    scrollMessagesToBottom(true);
    messageInput.focus();
  });

  messageInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      if (isAudioLocked) {
        stopAudioRecording(true);
        return;
      }
      const txt = messageInput.value.trim();
      if (txt && activePeer) {
        createMessageObject(activePeer, { type: 'text', text: txt });
        messageInput.value = '';
        updateComposerActionState();
        scrollMessagesToBottom(true);
        messageInput.focus();
      }
    }
  });

  micBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    pointerStartY = e.clientY;
    holdTimer = setTimeout(() => {
      startAudioRecording();
    }, 350);
  });

  micBtn.addEventListener('pointermove', (e) => {
    if (!isRecording || isAudioLocked) return;
    if (pointerStartY - e.clientY > 45) {
      isAudioLocked = true;
      audioModeLabel.textContent = 'Locked';
      micBtn.classList.add('hidden');
      lockedAudioBar.classList.remove('hidden');
    }
  });

  const handleMicRelease = () => {
    if (holdTimer) {
      clearTimeout(holdTimer);
      holdTimer = null;
      return;
    }
    if (isRecording && !isAudioLocked) {
      stopAudioRecording(true);
    }
  };

  micBtn.addEventListener('pointerup', handleMicRelease);
  micBtn.addEventListener('pointercancel', handleMicRelease);

  cancelLockedAudioBtn.addEventListener('click', () => stopAudioRecording(false));
  sendLockedAudioBtn.addEventListener('click', () => stopAudioRecording(true));

  socket.on('connect', () => {
    if (currentUser) {
      socket.emit('register-user', {
        username: currentUser.username,
        displayName: currentUser.displayName,
        avatarUrl: getUserObj(currentUser.username).avatarUrl || '',
        sessionId,
        showOnline: state.settings.showOnline
      }, (serverData) => {
        if (serverData && serverData.state) {
          mergeServerState(serverData.state);
          renderAll();
          if (activePeer) renderMessages(false);
        }
      });
      if (activePeer) {
        socket.emit('get-presence', { target: activePeer });
      }
    }
  });

  socket.on('presence-update', ({ username, online, lastSeen, showOnline }) => {
    const clean = normUser(username);
    if (!clean) return;
    presenceMap.set(clean, {
      online: Boolean(online),
      lastSeen: online ? null : (lastSeen || Date.now()),
      showOnline: showOnline !== false
    });
    if (activePeer === clean) {
      refreshPeerHeaderPresence();
    }
  });

  socket.on('profile-updated', ({ username, displayName, avatarUrl, showOnline }) => {
    const clean = normUser(username);
    if (!clean) return;
    ensureUserExists(clean, displayName || clean, avatarUrl || '');
    if (typeof showOnline === 'boolean') {
      const prev = presenceMap.get(clean) || { online: true, lastSeen: null };
      presenceMap.set(clean, { ...prev, showOnline });
    }
    if (currentUser) {
      renderAll();
      if (activePeer === clean) {
        peerNameEl.textContent = getUserDisplayName(clean);
        peerUsernameEl.textContent = `@${clean}`;
        updateSmallPeerAvatar(clean);
        refreshPeerHeaderPresence();
      }
    }
  });

  socket.on('chat-request', (req) => {
    const me = normUser(currentUser && currentUser.username);
    if (!me || normUser(req.to) !== me) return;
    const fromClean = normUser(req.from);
    ensureUserExists(fromClean);
    if (!state.requests.some((r) => r.id === req.id || (normUser(r.from) === fromClean && normUser(r.to) === me))) {
      state.requests.push({
        ...req,
        from: fromClean,
        to: me,
        status: req.status || 'pending',
        createdAt: req.createdAt || Date.now()
      });
      syncStateToServer();
      renderAll();
      triggerPushNotification('New Chat Request', `@${fromClean} sent a request`);
    }
  });

  socket.on('accept-request', ({ requestId, from, to }) => {
    const me = normUser(currentUser && currentUser.username);
    if (!me) return;
    const f = normUser(from);
    const t = normUser(to);
    if (f !== me && t !== me) return;

    let req = state.requests.find(
      (r) => r.id === requestId || (normUser(r.from) === f && normUser(r.to) === t)
    );
    if (req) {
      req.status = 'accepted';
    } else {
      state.requests.push({
        id: requestId || 'req_' + Date.now(),
        from: f,
        to: t,
        status: 'accepted',
        createdAt: Date.now()
      });
    }
    syncStateToServer();
    renderAll();
  });

  socket.on('send-message', (msg) => {
    const me = normUser(currentUser && currentUser.username);
    if (!me || normUser(msg.to) !== me) return;
    const senderClean = normUser(msg.sender);
    ensureAcceptedConnection(senderClean);

    const msgs = getMessages(senderClean);
    const existingIdx = msgs.findIndex((m) => m.id === msg.id);
    const receivedAt = Date.now();
    const isViewingNow = activePeer === senderClean && conversationDrawer.classList.contains('open');

    if (existingIdx >= 0) {
      msgs[existingIdx] = {
        ...msgs[existingIdx],
        ...msg,
        uploading: false,
        receivedAt: msgs[existingIdx].receivedAt || receivedAt
      };
    } else {
      msgs.push({
        ...msg,
        sender: senderClean,
        to: me,
        starred: false,
        uploading: false,
        receivedAt,
        readAt: isViewingNow ? receivedAt : null
      });
    }

    syncStateToServer();
    socket.emit('message-delivered', { msgId: msg.id, from: senderClean, receivedAt });
    if (isViewingNow) {
      socket.emit('message-read', { by: me, peer: senderClean, readAt: receivedAt });
      renderMessages(false);
    } else if (!(state.mutedPeers && state.mutedPeers[senderClean])) {
      triggerPushNotification(
        getUserDisplayName(senderClean),
        msg.type === 'text' ? msg.text : `Sent a ${msg.type}`
      );
    }
    renderChatsTab();
    updateBadges();
  });
// ---------------- [VIDEO UPLOAD & SOCKETS v8 - END] ----------------

    syncStateToServer();
    socket.emit('message-delivered', { msgId: msg.id, from: senderClean, receivedAt });
    if (isViewingNow) {
      socket.emit('message-read', { by: me, peer: senderClean, readAt: receivedAt });
      renderMessages(true);
    } else if (!(state.mutedPeers && state.mutedPeers[senderClean])) {
      triggerPushNotification(
        getUserDisplayName(senderClean),
        msg.type === 'text' ? msg.text : `Sent a ${msg.type}`
      );
    }
    renderChatsTab();
    updateBadges();
  });

  socket.on('edit-message-sync', ({ msgId, from, text, mediaTransform, editedAt }) => {
    if (!currentUser || !msgId) return;
    const peer = normUser(from);
    const msgs = getMessages(peer);
    const target = msgs.find((m) => m.id === msgId);
    if (target) {
      if (typeof text === 'string') target.text = text;
      if (mediaTransform) target.mediaTransform = mediaTransform;
      target.editedAt = editedAt || Date.now();
      syncStateToServer();
      if (activePeer === peer) renderMessages(false);
      renderChatsTab();
    }
  });

  socket.on('message-reaction', ({ msgId, from, emoji }) => {
    if (!currentUser || !msgId || !emoji) return;
    const senderClean = normUser(from);
    const msgs = getMessages(senderClean);
    const msg = msgs.find((m) => m.id === msgId);
    if (!msg) return;
    if (!Array.isArray(msg.reactions)) msg.reactions = [];
    const idx = msg.reactions.findIndex((r) => normUser(r.user) === senderClean && r.emoji === emoji);
    if (idx >= 0) {
      msg.reactions.splice(idx, 1);
    } else {
      msg.reactions.push({ user: senderClean, emoji });
    }
    syncStateToServer();
    if (activePeer === senderClean) {
      renderMessages(false);
    }
  });

  socket.on('live-location-update', ({ from, lat, lng }) => {
    const peer = normUser(from);
    if (!peer || !currentUser) return;
    const msgs = getMessages(peer);
    for (let i = msgs.length - 1; i >= 0; i -= 1) {
      if (msgs[i].type === 'location' && msgs[i].location && msgs[i].location.mode === 'live') {
        msgs[i].location.lat = Number(lat);
        msgs[i].location.lng = Number(lng);
        syncStateToServer();
        if (activePeer === peer) renderMessages(false);
        break;
      }
    }
  });

  socket.on('message-delivered', ({ msgId, from, receivedAt }) => {
    if (!currentUser) return;
    const msgs = getMessages(normUser(from));
    const target = msgs.find((m) => m.id === msgId);
    if (target) {
      target.uploading = false;
      target.receivedAt = receivedAt || Date.now();
      syncStateToServer();
      if (activePeer === normUser(from)) renderMessages(false);
    }
  });

  socket.on('message-read', ({ by, readAt }) => {
    if (!currentUser) return;
    const peer = normUser(by);
    const msgs = getMessages(peer);
    let changed = false;
    for (const m of msgs) {
      if (normUser(m.sender) === normUser(currentUser.username) && !m.readAt) {
        m.uploading = false;
        if (!m.receivedAt) m.receivedAt = readAt || Date.now();
        m.readAt = readAt || Date.now();
        changed = true;
      }
    }
    if (changed) {
      syncStateToServer();
      if (activePeer === peer) renderMessages(false);
    }
  });

  socket.on('call-offer', async (payload) => {
    if (!currentUser || normUser(payload.to) !== normUser(currentUser.username)) return;
    if (pc && callPeer === normUser(payload.from) && pc.signalingState !== 'closed') {
      if (payload.kind === 'video') {
        callKind = 'video';
        isVideoEnabled = true;
        isSpeakerOn = true;
      }
      try {
        await pc.setRemoteDescription(new RTCSessionDescription(payload.offer));
        await flushPendingIceCandidates();
        const ans = await pc.createAnswer();
        await pc.setLocalDescription(ans);
        socket.emit('call-answer', {
          from: normUser(currentUser.username),
          to: callPeer,
          answer: ans
        });
      } catch (_) {}
      await applyAudioOutputRouting();
      syncVideoStageUI();
      return;
    }
    showIncomingCallUI(payload);
  });

  socket.on('call-answer', async ({ answer }) => {
    if (!pc || !answer) return;
    stopOutgoingCallingTone();
    clearTimeout(callNoAnswerTimer);
    callNoAnswerTimer = null;
    callAvatarCircle.classList.remove('call-ring-anim');
    try {
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      await flushPendingIceCandidates();
      callStatusLabel.textContent = 'Connected';
      if (!callDurationInterval) startCallTimer();
    } catch (_) {}
    await applyAudioOutputRouting();
    syncVideoStageUI();
  });

  socket.on('call-ice-candidate', async ({ candidate }) => {
    if (!candidate) return;
    if (!pc || !pc.remoteDescription) {
      pendingIceCandidates.push(candidate);
      return;
    }
    try {
      await pc.addIceCandidate(new RTCIceCandidate(candidate));
    } catch (_) {}
  });

  socket.on('call-reject', ({ from }) => {
    if (callPeer && normUser(from) === callPeer) {
      stopAllCallTones();
      logCallRecord(callPeer, callKind, 'Declined');
      cleanupCallMediaAndOverlay();
    }
  });

  socket.on('call-end', ({ from }) => {
    if (callPeer && normUser(from) === callPeer) {
      stopAllCallTones();
      const statusText = callSeconds > 0 ? formatDuration(callSeconds) : 'Ended';
      logCallRecord(callPeer, callKind, statusText);
      cleanupCallMediaAndOverlay();
    }
  });

  socket.on('call-no-answer', ({ from, kind }) => {
    const caller = normUser(from);
    if (caller === callPeer) {
      stopAllCallTones();
    }
    if (caller) {
      logCallRecord(caller, kind || 'voice', 'No answer');
    }
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  }

  document.addEventListener('click', (e) => {
    if (!e.target.closest('#more-menu, #more-dots-btn')) {
      moreMenu.classList.add('hidden');
    }
    if (!e.target.closest('#emoji-picker-panel, #emoji-btn')) {
      emojiPickerPanel.classList.add('hidden');
    }
    if (!e.target.closest('#attach-menu-panel, #attach-btn')) {
      attachMenuPanel.classList.add('hidden');
    }
    if (!e.target.closest('#reaction-popover, .msg-bubble')) {
      hideReactionPopover();
    }
  });
  /* ---------------- [APP v6 - END]: EVENT LISTENERS & SOCKETS ---------------- */
})();

/* =====================================================================
 * END OF FILE: public/app.js | EDIT VERSION: v6
 * ===================================================================== */
