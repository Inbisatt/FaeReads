// easter-egg.js - Enhanced Easter Egg Functionality

// Track gift opens for achievements
let giftOpenCount = 0;
let lastGiftOpenDate = null;

// Enhanced Easter Egg Functionality
window.showFunFact = function() {
    const funFacts = [
        "Did you know? The average person reads 12 books per year!",
        "Reading 6 minutes a day can reduce stress by 68%! 📚",
        "The longest novel ever has 2.1 million words!",
        "You're building your very own mind palace with every book! 🏰",
        "Books are like passports to infinite worlds! ✈️",
        "The smell of old books is called 'biblichor'! 👃",
        "The world's most expensive book sold for $30.8 million! 💎",
        "Reading improves empathy and emotional intelligence! ❤️"
    ];
    const randomFact = funFacts[Math.floor(Math.random() * funFacts.length)];
    showAlert(`🎉 Fun Fact: ${randomFact}`, 'info');
};

// Daily Reading Quote
function showDailyQuote() {
    const quotes = [
        { quote: "The more that you read, the more things you will know. The more that you learn, the more places you'll go.", author: "Dr. Seuss" },
        { quote: "A reader lives a thousand lives before he dies. The man who never reads lives only one.", author: "George R.R. Martin" },
        { quote: "Books are a uniquely portable magic.", author: "Stephen King" },
        { quote: "Reading is to the mind what exercise is to the body.", author: "Joseph Addison" },
        { quote: "There is no friend as loyal as a book.", author: "Ernest Hemingway" },
        { quote: "So many books, so little time.", author: "Frank Zappa" },
        { quote: "Reading brings us unknown friends.", author: "Honoré de Balzac" }
    ];
    const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
    showAlert(`📖 "${randomQuote.quote}" - ${randomQuote.author}`, 'success');
}

// Book Recommendation
function showBookRecommendation() {
    const recommendations = [
        { title: "The Night Circus", author: "Erin Morgenstern", reason: "Magical realism that will transport you to another world!" },
        { title: "Project Hail Mary", author: "Andy Weir", reason: "Science fiction that's both hilarious and mind-bending!" },
        { title: "The House in the Cerulean Sea", author: "T.J. Klune", reason: "A warm hug in book form - perfect comfort reading!" },
        { title: "Piranesi", author: "Susanna Clarke", reason: "A mysterious, dreamlike book that will haunt you beautifully!" },
        { title: "The Invisible Life of Addie LaRue", author: "V.E. Schwab", reason: "For when you want to be swept away by a timeless love story!" }
    ];
    const rec = recommendations[Math.floor(Math.random() * recommendations.length)];
    showAlert(`📚 Recommendation: "${rec.title}" by ${rec.author}\n${rec.reason}`, 'warning');
}

// Reading Challenge
function showReadingChallenge() {
    const challenges = [
        "📖 Read a book from a genre you've never tried before!",
        "🌍 Read a book set in a country you've never visited!",
        "⏳ Read a book published the year you were born!",
        "🎭 Read a book that's been adapted into a movie or TV show!",
        "🤝 Read a book recommended by a friend!",
        "🌈 Read a book with a colorful cover!",
        "📚 Re-read a book you loved as a child!"
    ];
    const challenge = challenges[Math.floor(Math.random() * challenges.length)];
    showAlert(`🎯 Daily Challenge: ${challenge}`, 'primary');
}

// Mood-based Message
function showMoodBasedMessage() {
    const messages = [
        { mood: 'happy', message: "🌟 Your reading journey is making the literary world brighter! Keep shining!" },
        { mood: 'motivational', message: "🚀 Every page you turn is a step toward infinite possibilities! Keep going!" },
        { mood: 'cozy', message: "☕ Perfect weather for curling up with a good book, don't you think?" },
        { mood: 'curious', message: "🔍 What new worlds will you discover in your next reading session?" },
        { mood: 'proud', message: "📚 Look at all those books you've conquered! You're a reading champion!" }
    ];
    const selected = messages[Math.floor(Math.random() * messages.length)];
    showAlert(selected.message, 'info');
}

// Interactive Mini-game
function startMiniGame() {
    const games = [
        () => {
            const bookEmojis = ['📚', '📖', '📕', '📗', '📘', '📙', '📓'];
            const target = bookEmojis[Math.floor(Math.random() * bookEmojis.length)];
            const userChoice = prompt(`Quick! Which emoji is the book?\n${bookEmojis.join(' ')}`);
            if (userChoice === target) {
                showAlert('🎉 Correct! You won a virtual bookmark! 📑', 'success');
            } else {
                showAlert(`Almost! It was ${target}. Better luck next time!`, 'warning');
            }
        },
        () => {
            const guess = prompt("I'm thinking of a number between 1-10. What is it?");
            const correct = Math.floor(Math.random() * 10) + 1;
            if (parseInt(guess) === correct) {
                showAlert('🎯 You guessed it! Your intuition is reader-approved!', 'success');
            } else {
                showAlert(`It was ${correct}. But hey, great guessing practice!`, 'info');
            }
        }
    ];
    
    const game = games[Math.floor(Math.random() * games.length)];
    game();
}

// Load gift open history
function loadGiftHistory() {
    giftOpenCount = parseInt(localStorage.getItem('giftOpenCount')) || 0;
    lastGiftOpenDate = localStorage.getItem('lastGiftOpenDate');
}

function handleGiftOpen() {
    const today = new Date().toDateString();
    
    // Check if it's a new day
    if (lastGiftOpenDate !== today) {
        giftOpenCount++;
        lastGiftOpenDate = today;
        
        // Save to localStorage
        localStorage.setItem('giftOpenCount', giftOpenCount.toString());
        localStorage.setItem('lastGiftOpenDate', today);
    }
    
    // Choose random interaction
    const interactions = [
        showFunFact,
        showDailyQuote,
        showBookRecommendation,
        showReadingChallenge,
        showMoodBasedMessage,
        startMiniGame
    ];
    
    const randomInteraction = interactions[Math.floor(Math.random() * interactions.length)];
    randomInteraction();
    
    // Add some visual feedback
    const giftButton = document.querySelector('.easter-egg');
    if (giftButton) {
        giftButton.style.transform = 'scale(0.9)';
        setTimeout(() => {
            giftButton.style.transform = 'scale(1)';
        }, 150);
    }
}

// Enhanced alert function
function showAlert(message, type = 'info') {
    // Remove any existing custom alerts
    const existingAlert = document.querySelector('.custom-alert');
    if (existingAlert) {
        existingAlert.remove();
    }
    
    const alertDiv = document.createElement('div');
    alertDiv.className = `custom-alert alert alert-${type} alert-dismissible fade show`;
    alertDiv.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 9999;
        min-width: 300px;
        max-width: 400px;
        border-radius: 15px;
        border: none;
        box-shadow: 0 8px 25px rgba(0,0,0,0.15);
        animation: slideInRight 0.5s ease-out;
    `;
    
    alertDiv.innerHTML = `
        <div style="display: flex; align-items: center;">
            <div style="flex: 1; white-space: pre-line;">${message}</div>
            <button type="button" class="btn-close" data-bs-dismiss="alert" style="margin-left: 10px;"></button>
        </div>
    `;
    
    document.body.appendChild(alertDiv);
    
    // Auto dismiss after 5 seconds
    setTimeout(() => {
        if (alertDiv.parentNode) {
            alertDiv.remove();
        }
    }, 5000);
}

// Initialize Easter Egg on page load
function initializeEasterEgg() {
    loadGiftHistory();
    
    // Don't create if already exists
    if (document.querySelector('.easter-egg')) return;
    
    // Create and add the gift box button
    const easterEggBtn = document.createElement('button');
    easterEggBtn.className = 'easter-egg';
    easterEggBtn.innerHTML = '🎁';
    easterEggBtn.setAttribute('data-bs-toggle', 'tooltip');
    easterEggBtn.setAttribute('data-bs-placement', 'left');
    easterEggBtn.setAttribute('data-bs-title', 'Click for a surprise! 🎁');
    easterEggBtn.onclick = handleGiftOpen;
    
    document.body.appendChild(easterEggBtn);
    
    // Initialize Bootstrap tooltip if available
    if (typeof bootstrap !== 'undefined') {
        new bootstrap.Tooltip(easterEggBtn);
    }
}

// Initialize when the page loads
document.addEventListener('DOMContentLoaded', initializeEasterEgg);