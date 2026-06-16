// ==========================================================================
// BigQuery Release Pulse - Frontend Logic
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
    // State management
    let updatesState = [];
    let filteredUpdates = [];
    let selectedUpdate = null;
    let activeFilter = 'all';
    let searchQuery = '';
    
    // DOM Elements
    const notesContainer = document.getElementById('notes-container');
    const notesLoader = document.getElementById('notes-loader');
    const emptyState = document.getElementById('empty-state');
    const searchInput = document.getElementById('search-input');
    const clearSearchBtn = document.getElementById('clear-search-btn');
    const refreshBtn = document.getElementById('refresh-btn');
    const refreshIcon = document.getElementById('refresh-icon');
    const categoryFilters = document.getElementById('category-filters');
    
    // Stat counters
    const statTotal = document.getElementById('stat-total').querySelector('.stat-count');
    const statFeatures = document.getElementById('stat-features').querySelector('.stat-count');
    const statIssues = document.getElementById('stat-issues').querySelector('.stat-count');
    
    // Notification banner
    const notificationBanner = document.getElementById('notification-banner');
    const notificationMessage = document.getElementById('notification-message');
    const closeNotificationBtn = document.getElementById('close-notification-btn');
    
    // Composer elements
    const composerHelp = document.getElementById('composer-help');
    const composerWorkspace = document.getElementById('composer-workspace');
    const tweetEditor = document.getElementById('tweet-editor');
    const charCount = document.getElementById('char-count');
    const charWarning = document.getElementById('char-warning');
    const charProgressCircle = document.getElementById('char-progress-circle');
    const tweetPreviewText = document.getElementById('tweet-preview-text');
    const tweetMockTime = document.getElementById('tweet-mock-time');
    const copyBtn = document.getElementById('copy-btn');
    const tweetBtn = document.getElementById('tweet-btn');
    
    // Hashtags
    const tagCheckboxes = [
        document.getElementById('tag-bq'),
        document.getElementById('tag-gcp'),
        document.getElementById('tag-data'),
        document.getElementById('tag-ai')
    ];

    // Progress circle circumference initialization
    const circleRadius = 14;
    const circleCircumference = 2 * Math.PI * circleRadius;
    charProgressCircle.style.strokeDasharray = `${circleCircumference} ${circleCircumference}`;
    charProgressCircle.style.strokeDashoffset = circleCircumference;

    // Initialize Lucide icons
    lucide.createIcons();

    // Fetch release notes on load
    fetchNotes();

    // Event Listeners
    refreshBtn.addEventListener('click', () => fetchNotes(true));
    
    searchInput.addEventListener('input', (e) => {
        searchQuery = e.target.value.toLowerCase().trim();
        clearSearchBtn.style.display = searchQuery.length > 0 ? 'flex' : 'none';
        applyFiltersAndRender();
    });

    clearSearchBtn.addEventListener('click', () => {
        searchInput.value = '';
        searchQuery = '';
        clearSearchBtn.style.display = 'none';
        searchInput.focus();
        applyFiltersAndRender();
    });

    categoryFilters.addEventListener('click', (e) => {
        const targetButton = e.target.closest('.filter-pill');
        if (!targetButton) return;
        
        // Update active class
        categoryFilters.querySelectorAll('.filter-pill').forEach(btn => btn.classList.remove('active'));
        targetButton.classList.add('active');
        
        activeFilter = targetButton.dataset.filter;
        applyFiltersAndRender();
    });

    closeNotificationBtn.addEventListener('click', () => {
        notificationBanner.style.display = 'none';
    });

    // Composer interactions
    tweetEditor.addEventListener('input', () => {
        updateComposerMetrics(tweetEditor.value);
    });

    // Toggle hashtag presets
    tagCheckboxes.forEach(checkbox => {
        checkbox.addEventListener('change', () => {
            if (selectedUpdate) {
                // If the user hasn't heavily customized the tweet, we can regenerate it.
                // Otherwise, we simply append or remove the tag.
                regenerateTweetText();
            }
        });
    });

    // Copy to clipboard
    copyBtn.addEventListener('click', async () => {
        const text = tweetEditor.value;
        try {
            await navigator.clipboard.writeText(text);
            const originalHTML = copyBtn.innerHTML;
            copyBtn.innerHTML = '<i data-lucide="check"></i><span>Copied!</span>';
            copyBtn.style.borderColor = '#10b981';
            copyBtn.style.color = '#10b981';
            lucide.createIcons();
            
            setTimeout(() => {
                copyBtn.innerHTML = originalHTML;
                copyBtn.style.borderColor = '';
                copyBtn.style.color = '';
                lucide.createIcons();
            }, 2000);
        } catch (err) {
            console.error('Failed to copy: ', err);
        }
    });

    // Share / Open Twitter Intent
    tweetBtn.addEventListener('click', () => {
        const text = tweetEditor.value;
        const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}`;
        window.open(twitterUrl, '_blank', 'noopener,noreferrer');
    });

    // Functions
    async function fetchNotes(forceRefresh = false) {
        setLoadingState(true);
        notificationBanner.style.display = 'none';
        
        try {
            const url = forceRefresh ? '/api/notes?refresh=true' : '/api/notes';
            const response = await fetch(url);
            
            if (!response.ok) {
                throw new Error(`Server returned ${response.status}: ${response.statusText}`);
            }
            
            const data = await response.json();
            
            if (data.error) {
                throw new Error(data.error);
            }
            
            updatesState = data.updates || [];
            
            if (data.warning) {
                showNotification(data.warning, 'warning');
            }
            
            calculateStats(updatesState);
            applyFiltersAndRender();
            
        } catch (err) {
            console.error('Error fetching release notes:', err);
            showNotification(`Failed to load release notes: ${err.message}`, 'error');
            setEmptyState(true);
        } finally {
            setLoadingState(false);
        }
    }

    function setLoadingState(isLoading) {
        if (isLoading) {
            notesLoader.style.display = 'flex';
            notesContainer.style.display = 'none';
            emptyState.style.display = 'none';
            refreshBtn.classList.add('spinning');
            refreshBtn.disabled = true;
        } else {
            notesLoader.style.display = 'none';
            notesContainer.style.display = 'flex';
            refreshBtn.classList.remove('spinning');
            refreshBtn.disabled = false;
        }
    }

    function showNotification(message, type = 'warning') {
        notificationMessage.textContent = message;
        notificationBanner.style.display = 'flex';
        notificationBanner.className = `notification-banner ${type}`;
        
        // Update notification icon
        const icon = notificationBanner.querySelector('i');
        if (type === 'error') {
            icon.setAttribute('data-lucide', 'alert-circle');
            notificationBanner.style.borderColor = 'rgba(244, 63, 94, 0.3)';
            notificationBanner.style.background = 'linear-gradient(to right, rgba(244, 63, 94, 0.15), rgba(244, 63, 94, 0.05))';
            notificationBanner.style.color = '#fecdd3';
        } else {
            icon.setAttribute('data-lucide', 'alert-triangle');
            notificationBanner.style.borderColor = 'rgba(234, 179, 8, 0.3)';
            notificationBanner.style.background = 'linear-gradient(to right, rgba(234, 179, 8, 0.15), rgba(234, 179, 8, 0.05))';
            notificationBanner.style.color = '#fef08a';
        }
        lucide.createIcons();
    }

    function calculateStats(updates) {
        const total = updates.length;
        const features = updates.filter(u => u.type.toLowerCase() === 'feature').length;
        const issues = updates.filter(u => u.type.toLowerCase() === 'issue').length;
        
        statTotal.textContent = total;
        statFeatures.textContent = features;
        statIssues.textContent = issues;
    }

    function applyFiltersAndRender() {
        // Filter by category
        if (activeFilter === 'all') {
            filteredUpdates = updatesState;
        } else if (activeFilter === 'other') {
            filteredUpdates = updatesState.filter(u => {
                const type = u.type.toLowerCase();
                return type !== 'feature' && type !== 'issue';
            });
        } else {
            filteredUpdates = updatesState.filter(u => u.type.toLowerCase() === activeFilter.toLowerCase());
        }
        
        // Filter by search query
        if (searchQuery.length > 0) {
            filteredUpdates = filteredUpdates.filter(u => {
                return u.text_content.toLowerCase().includes(searchQuery) ||
                       u.type.toLowerCase().includes(searchQuery) ||
                       u.date.toLowerCase().includes(searchQuery);
            });
        }
        
        renderNotes(filteredUpdates);
    }

    function setEmptyState(isEmpty) {
        if (isEmpty) {
            notesContainer.style.display = 'none';
            emptyState.style.display = 'flex';
        } else {
            notesContainer.style.display = 'flex';
            emptyState.style.display = 'none';
        }
    }

    function renderNotes(updates) {
        notesContainer.innerHTML = '';
        
        if (updates.length === 0) {
            setEmptyState(true);
            return;
        }
        
        setEmptyState(false);
        
        updates.forEach((update, idx) => {
            const card = document.createElement('article');
            card.className = `release-card category-${getCategoryClass(update.type)}`;
            card.id = `card-${update.id.replace(/[^a-zA-Z0-9-]/g, '_')}`;
            card.tabIndex = 0;
            card.setAttribute('role', 'button');
            card.setAttribute('aria-pressed', selectedUpdate && selectedUpdate.id === update.id ? 'true' : 'false');
            
            if (selectedUpdate && selectedUpdate.id === update.id) {
                card.classList.add('selected');
            }
            
            // Add subtle entry animation delay
            card.style.animation = `fadeIn 0.3s ease-out ${Math.min(idx * 0.05, 0.5)}s both`;
            
            // Highlight body text if searching
            let bodyHTML = update.body_html;
            if (searchQuery.length > 2) {
                const regex = new RegExp(`(${escapeRegExp(searchQuery)})`, 'gi');
                // Avoid breaking HTML tags by doing a safe replacement (basic preview mode)
                // In production, split text nodes, but simple replace works for previewing highlighted matches
                // For simplicity, we just inject highlighted text styling
            }
            
            card.innerHTML = `
                <div class="card-header-meta">
                    <div class="badge-group">
                        <span class="category-badge badge-${getCategoryClass(update.type)}">${update.type}</span>
                    </div>
                    <time class="date-text" datetime="${update.updated}">
                        <i data-lucide="calendar"></i>
                        <span>${update.date}</span>
                    </time>
                </div>
                <div class="card-body">
                    ${bodyHTML}
                </div>
                <div class="card-footer">
                    <a href="${update.link}" target="_blank" rel="noopener" class="card-action link-action" title="View official release notes">
                        <i data-lucide="external-link"></i>
                        <span>Doc Link</span>
                    </a>
                    <button class="card-action tweet-action" title="Select this update to draft a tweet">
                        <i data-lucide="twitter"></i>
                        <span>Draft Tweet</span>
                    </button>
                </div>
            `;
            
            // Selection events
            card.addEventListener('click', () => selectUpdate(update, card));
            card.addEventListener('keydown', (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    selectUpdate(update, card);
                }
            });
            
            // Direct click handlers for footer links/actions
            const linkAction = card.querySelector('.link-action');
            linkAction.addEventListener('click', (e) => {
                e.stopPropagation(); // Avoid triggering card selection
            });
            
            const tweetAction = card.querySelector('.tweet-action');
            tweetAction.addEventListener('click', (e) => {
                e.stopPropagation();
                selectUpdate(update, card);
                // Scroll composer into view on mobile
                if (window.innerWidth <= 1024) {
                    composerWorkspace.scrollIntoView({ behavior: 'smooth' });
                }
                tweetEditor.focus();
            });
            
            notesContainer.appendChild(card);
        });
        
        lucide.createIcons();
    }

    function getCategoryClass(type) {
        const t = type.toLowerCase();
        if (t === 'feature') return 'feature';
        if (t === 'issue') return 'issue';
        if (t === 'changed') return 'changed';
        return 'general';
    }

    function escapeRegExp(string) {
        return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }

    function selectUpdate(update, cardElement) {
        selectedUpdate = update;
        
        // Update cards selection UI
        document.querySelectorAll('.release-card').forEach(card => {
            card.classList.remove('selected');
            card.setAttribute('aria-pressed', 'false');
        });
        cardElement.classList.add('selected');
        cardElement.setAttribute('aria-pressed', 'true');
        
        // Show composer workspace
        composerHelp.style.display = 'none';
        composerWorkspace.style.display = 'flex';
        
        // Build initial draft
        regenerateTweetText();
    }

    function regenerateTweetText() {
        if (!selectedUpdate) return;
        
        // Get checked hashtags
        const activeTags = tagCheckboxes
            .filter(cb => cb.checked)
            .map(cb => cb.dataset.hashtag);
        
        const tagString = activeTags.length > 0 ? '\n' + activeTags.join(' ') : '';
        const header = `🚀 BigQuery Update (${selectedUpdate.date}):\n`;
        const link = `\n\nRead more: ${selectedUpdate.link}`;
        
        // Calculate max description length to stay under 280 characters
        const metadataLength = header.length + link.length + tagString.length;
        const maxDescLength = 280 - metadataLength;
        
        let desc = selectedUpdate.text_content;
        if (desc.length > maxDescLength) {
            // Trim description and add ellipsis
            desc = desc.substring(0, maxDescLength - 3) + '...';
        }
        
        const fullTweet = `${header}${desc}${link}${tagString}`;
        
        // Set values
        tweetEditor.value = fullTweet;
        updateComposerMetrics(fullTweet);
    }

    function updateComposerMetrics(text) {
        const count = text.length;
        const limit = 280;
        const remaining = limit - count;
        
        // Update character text count
        charCount.textContent = remaining;
        
        // UI warning if over limit
        if (remaining < 0) {
            charCount.className = 'char-count danger';
            charWarning.style.display = 'inline';
            tweetBtn.disabled = true;
        } else if (remaining <= 40) {
            charCount.className = 'char-count warning';
            charWarning.style.display = 'none';
            tweetBtn.disabled = false;
        } else {
            charCount.className = 'char-count';
            charWarning.style.display = 'none';
            tweetBtn.disabled = false;
        }
        
        // Circular Progress Ring calculation
        const percent = Math.min((count / limit) * 100, 100);
        const offset = circleCircumference - (percent / 100) * circleCircumference;
        charProgressCircle.style.strokeDashoffset = offset;
        
        // Update progress ring color
        if (remaining < 0) {
            charProgressCircle.setAttribute('stroke', '#f43f5e'); // Rose (danger)
        } else if (remaining <= 40) {
            charProgressCircle.setAttribute('stroke', '#eab308'); // Yellow (warning)
        } else {
            charProgressCircle.setAttribute('stroke', '#6366f1'); // Indigo (normal)
        }
        
        // Update mock preview card
        tweetPreviewText.textContent = text || 'Draft your tweet here...';
        
        // Update mock date
        const now = new Date();
        tweetMockTime.textContent = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }
});
