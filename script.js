// ========== Firebase Configuration ==========
const firebaseConfig = {
    apiKey: "AIzaSyB77bnLwsyfsk1mOL34salW6ptqZklaR_I",
    authDomain: "faereads-faa9f.firebaseapp.com",
    projectId: "faereads-faa9f",
    storageBucket: "faereads-faa9f.appspot.com",
    messagingSenderId: "409377118535",
    appId: "1:409377118535:web:74c943035a786d2d245462"
};

if (!firebase.apps.length) firebase.initializeApp(firebaseConfig);
const auth = firebase.auth();
const db = firebase.firestore();

// ========== Utility Functions ==========
function showNotification(message, type = 'info', duration = 4000) {
    const existingNotifications = document.querySelectorAll('.custom-notification');
    existingNotifications.forEach(notif => notif.remove());

    const notification = document.createElement('div');
    notification.className = `custom-notification alert alert-${type} alert-dismissible fade show`;
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        z-index: 1060;
        min-width: 300px;
        box-shadow: 0 4px 12px rgba(0,0,0,0.15);
        border-radius: 8px;
        border: none;
    `;
    
    const icon = type === 'success' ? '✅' : type === 'error' ? '❌' : type === 'warning' ? '⚠️' : 'ℹ️';
    notification.innerHTML = `
        ${icon} ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;

    document.body.appendChild(notification);

    if (duration > 0) {
        setTimeout(() => {
            if (notification.parentNode) notification.remove();
        }, duration);
    }
}

function handleError(error, context = 'operation') {
    console.error(`Error in ${context}:`, error);
    
    const userFriendlyMessages = {
        'permission-denied': 'You do not have permission to perform this action.',
        'unauthenticated': 'Please log in to continue.',
        'not-found': 'The requested resource was not found.',
        'network-error': 'Network error. Please check your connection.',
        'default': 'Something went wrong. Please try again.'
    };

    const message = userFriendlyMessages[error?.code] || error?.message || userFriendlyMessages.default;
    showNotification(`${message} (${context})`, 'error');
}

function redirectTo(url) {
    window.location.href = url;
}

function getCurrentPage() {
    return window.location.pathname.split("/").pop();
}

function escapeHtml(str = "") {
    return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function showLoadingState(container, message = 'Loading...') {
    container.innerHTML = `
        <div class="text-center py-4">
            <div class="spinner-border text-danger" role="status">
                <span class="visually-hidden">Loading...</span>
            </div>
            <p class="mt-2 text-muted">${message}</p>
        </div>
    `;
}

function showButtonLoading(button, text = 'Loading...') {
    button.disabled = true;
    button.innerHTML = `
        <span class="spinner-border spinner-border-sm" role="status" aria-hidden="true"></span>
        ${text}
    `;
    return button;
}

function hideButtonLoading(button, originalText) {
    button.disabled = false;
    button.innerHTML = originalText;
}

function getAmazonLink(bookTitle, author) {
    const searchQuery = encodeURIComponent(`${bookTitle} ${author}`);
    return `https://www.amazon.com/s?k=${searchQuery}&i=stripbooks`;
}

// ========== Review & Rating System ==========
function createRatingStars(rating = 0, interactive = false, size = 'sm') {
    const starSize = size === 'sm' ? '16px' : '20px';
    let starsHTML = '';
    
    for (let i = 1; i <= 5; i++) {
        const filled = i <= rating;
        if (interactive) {
            starsHTML += `
                <span class="star ${filled ? 'filled' : ''}" data-rating="${i}" 
                      style="font-size:${starSize}; cursor:pointer; color: ${filled ? '#ffc107' : '#ddd'};">
                    ★
                </span>
            `;
        } else {
            starsHTML += `
                <span style="font-size:${starSize}; color: ${filled ? '#ffc107' : '#ddd'};">
                    ★
                </span>
            `;
        }
    }
    return `<div class="rating-stars" style="display:inline-block;">${starsHTML}</div>`;
}

async function submitReview(bookId, rating, reviewText) {
    const user = auth.currentUser;
    if (!user) {
        showAlert("Please log in to submit a review!");
        return false;
    }

    try {
        const reviewData = {
            userId: user.uid,
            userEmail: user.email,
            bookId: bookId,
            rating: rating,
            reviewText: reviewText,
            createdAt: firebase.firestore.FieldValue.serverTimestamp()
        };

        await db.collection('reviews').add(reviewData);
        await updateBookRating(bookId);
        return true;
    } catch (err) {
        console.error("Error submitting review:", err);
        return false;
    }
}

async function updateBookRating(bookId) {
    try {
        const reviewsSnapshot = await db.collection('reviews')
            .where('bookId', '==', bookId)
            .get();

        if (reviewsSnapshot.empty) return;

        let totalRating = 0;
        let reviewCount = 0;

        reviewsSnapshot.forEach(doc => {
            const review = doc.data();
            totalRating += review.rating;
            reviewCount++;
        });

        const averageRating = (totalRating / reviewCount).toFixed(1);
        const bookQuery = await db.collection('books')
            .where('__name__', '==', bookId)
            .get();

        if (!bookQuery.empty) {
            await db.collection('books').doc(bookId).update({
                averageRating: parseFloat(averageRating),
                reviewCount: reviewCount
            });
        }
    } catch (err) {
        console.error("Error updating book rating:", err);
    }
}

async function getBookReviews(bookId) {
    try {
        const reviewsSnapshot = await db.collection('reviews')
            .where('bookId', '==', bookId)
            .orderBy('createdAt', 'desc')
            .limit(10)
            .get();

        const reviews = [];
        reviewsSnapshot.forEach(doc => {
            reviews.push({
                id: doc.id,
                ...doc.data()
            });
        });
        return reviews;
    } catch (err) {
        console.error("Error fetching reviews:", err);
        return [];
    }
}

function createReviewModal(book) {
    const modal = document.createElement('div');
    modal.classList.add('book-modal');
    modal.innerHTML = `
        <div class="modal-overlay"></div>
        <div class="modal-content" style="max-width:500px;">
            <div class="modal-header" style="border-bottom:1px solid #E6D5C3;">
                <h4>Review "${book.title}"</h4>
                <button class="btn-close close-modal"></button>
            </div>
            
            <div class="modal-body">
                <div id="reviewFormSection">
                    <div class="text-center mb-3">
                        <p class="mb-2"><strong>How would you rate this book?</strong></p>
                        <div id="interactiveStars" class="mb-3"></div>
                        <small id="ratingText" class="text-muted">Select a rating</small>
                    </div>
                    
                    <div class="mb-3">
                        <textarea id="reviewText" class="form-control" rows="4" 
                                placeholder="Share your thoughts about this book... (optional)"
                                style="border-radius:10px; border:1px solid #E6D5C3;"></textarea>
                    </div>
                    
                    <div class="d-flex gap-2">
                        <button id="submitReviewBtn" class="btn btn-danger flex-fill">Submit Review</button>
                        <button class="btn btn-outline-secondary view-reviews-btn">View Reviews</button>
                    </div>
                </div>
                
                <div id="reviewsListSection" style="display:none;">
                    <div class="d-flex justify-content-between align-items-center mb-3">
                        <h5>Reader Reviews</h5>
                        <button class="btn btn-sm btn-outline-secondary back-to-review-btn">← Back</button>
                    </div>
                    <div id="reviewsList"></div>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    setupReviewModal(modal, book);
    return modal;
}

function setupReviewModal(modal, book) {
    let currentRating = 0;
    const interactiveStars = modal.querySelector('#interactiveStars');
    const ratingText = modal.querySelector('#ratingText');
    const reviewText = modal.querySelector('#reviewText');
    const submitBtn = modal.querySelector('#submitReviewBtn');
    const viewReviewsBtn = modal.querySelector('.view-reviews-btn');
    const backBtn = modal.querySelector('.back-to-review-btn');
    const reviewFormSection = modal.querySelector('#reviewFormSection');
    const reviewsListSection = modal.querySelector('#reviewsListSection');
    const reviewsList = modal.querySelector('#reviewsList');

    interactiveStars.innerHTML = createRatingStars(0, true, 'md');
    
    modal.querySelectorAll('.star').forEach(star => {
        star.addEventListener('click', () => {
            currentRating = parseInt(star.dataset.rating);
            updateStarsDisplay();
        });

        star.addEventListener('mouseover', () => {
            const hoverRating = parseInt(star.dataset.rating);
            modal.querySelectorAll('.star').forEach(s => {
                s.style.color = parseInt(s.dataset.rating) <= hoverRating ? '#ffc107' : '#ddd';
            });
        });

        star.addEventListener('mouseout', updateStarsDisplay);
    });

    function updateStarsDisplay() {
        modal.querySelectorAll('.star').forEach(star => {
            star.style.color = parseInt(star.dataset.rating) <= currentRating ? '#ffc107' : '#ddd';
        });
        
        const ratingLabels = ['Select a rating', 'Poor', 'Fair', 'Good', 'Very Good', 'Excellent'];
        ratingText.textContent = ratingLabels[currentRating];
    }

    submitBtn.addEventListener('click', async () => {
        if (currentRating === 0) {
            showAlert('Please select a rating');
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Submitting...';

        const success = await submitReview(book.id || book.title, currentRating, reviewText.value.trim());
        
        if (success) {
            showAlert('Review submitted successfully! 🌟');
            modal.remove();
        } else {
            showAlert('Error submitting review. Please try again.');
        }

        submitBtn.disabled = false;
        submitBtn.textContent = 'Submit Review';
    });

    viewReviewsBtn.addEventListener('click', async () => {
        reviewFormSection.style.display = 'none';
        reviewsListSection.style.display = 'block';
        
        reviewsList.innerHTML = '<p class="text-center">Loading reviews...</p>';
        const reviews = await getBookReviews(book.id || book.title);
        
        if (reviews.length === 0) {
            reviewsList.innerHTML = '<p class="text-center text-muted">No reviews yet. Be the first to review!</p>';
        } else {
            reviewsList.innerHTML = reviews.map(review => `
                <div class="review-item mb-3 p-3" style="background:#FFF9F3; border-radius:10px;">
                    <div class="d-flex justify-content-between align-items-start mb-2">
                        <strong>${review.userEmail}</strong>
                        <small class="text-muted">${new Date(review.createdAt?.toDate()).toLocaleDateString()}</small>
                    </div>
                    <div class="mb-2">${createRatingStars(review.rating, false, 'sm')}</div>
                    ${review.reviewText ? `<p class="mb-0" style="font-size:0.9rem;">${review.reviewText}</p>` : ''}
                </div>
            `).join('');
        }
    });

    backBtn.addEventListener('click', () => {
        reviewsListSection.style.display = 'none';
        reviewFormSection.style.display = 'block';
    });

    modal.querySelector('.close-modal').addEventListener('click', () => modal.remove());
    modal.querySelector('.modal-overlay').addEventListener('click', () => modal.remove());
}

// ========== Book Management ==========
async function addBookToList(bookData, listType) {
    const user = auth.currentUser;
    if (!user) {
        showAlert("Please log in first!");
        return false;
    }

    try {
        // Extract page count from Google Books data if available
        const pageCount = bookData.volumeInfo?.pageCount || 
                         bookData.pageCount || 
                         null;

        const bookDoc = {
            userId: user.uid,
            title: bookData.title,
            author: bookData.author,
            image: bookData.image,
            description: bookData.description || '',
            listType: listType,
            progress: 0, // Start with 0% progress
            currentPage: 0, // Start at page 0
            rating: null,
            pageCount: pageCount, // Store the page count from Google Books
            volumeInfo: bookData.volumeInfo ? {
                pageCount: bookData.volumeInfo.pageCount,
                categories: bookData.volumeInfo.categories,
                publishedDate: bookData.volumeInfo.publishedDate,
                publisher: bookData.volumeInfo.publisher
            } : null,
            status: 'to-read', // Default status
            addedAt: firebase.firestore.FieldValue.serverTimestamp(),
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
        };

        await db.collection("books").add(bookDoc);
        showAlert(`📚 "${bookData.title}" added to ${listType === "mybooks" ? "My Books" : "Reading List"}!`);
        return true;
    } catch (err) {
        console.error("Error adding book:", err);
        showAlert("Error adding book.");
        return false;
    }
}

function createBookCard(book, showDetails = true) {
    const info = book.volumeInfo || book;
    const title = info.title || "Untitled";
    const author = info.authors ? info.authors.join(", ") : "Unknown Author";
    const image = info.imageLinks?.thumbnail || book.image || "https://via.placeholder.com/128x195?text=No+Cover";
    const description = info.description ? info.description.substring(0, 180) + "..." : "No description available.";
    const amazonLink = getAmazonLink(title, author);
    const averageRating = book.averageRating || 0;
    const reviewCount = book.reviewCount || 0;
    const pageCount = info.pageCount || book.pageCount || null;

    return `
        <div class="card shadow-sm" style="border-radius:16px; background-color:#FFF9F3; transition:transform .2s; width:180px;">
            <img src="${image}" alt="${title}" class="card-img-top" style="border-radius:14px; height:240px; object-fit:cover;">
            <div class="card-body text-center" style="padding:10px;">
                <h6 class="book-title" style="font-family:'Playfair Display',serif; color:#4B3A2F;">${title}</h6>
                <p class="book-author text-muted" style="font-size:0.9rem;">${author}</p>
                
                ${pageCount ? `<p class="small text-muted mb-2">${pageCount} pages</p>` : ''}
                
                <div class="mb-2">
                    ${createRatingStars(averageRating, false, 'sm')}
                    ${reviewCount > 0 ? `<small class="text-muted">(${reviewCount})</small>` : '<small class="text-muted">No reviews</small>'}
                </div>
                
                <div class="mt-2">
                    <button class="btn btn-sm btn-danger add-to-mybooks" 
                            data-title="${escapeHtml(title)}" 
                            data-author="${escapeHtml(author)}" 
                            data-image="${escapeHtml(image)}" 
                            data-description="${escapeHtml(description)}"
                            data-pagecount="${pageCount || ''}">My Books</button>
                    <button class="btn btn-sm btn-outline-danger add-to-readinglist"
                            data-title="${escapeHtml(title)}" 
                            data-author="${escapeHtml(author)}" 
                            data-image="${escapeHtml(image)}" 
                            data-description="${escapeHtml(description)}"
                            data-pagecount="${pageCount || ''}">Reading List</button>
                    <a href="${amazonLink}" target="_blank" class="btn btn-sm btn-warning mt-1">Buy on Amazon</a>
                    ${showDetails ? `
                        <button class="btn btn-sm btn-outline-secondary view-details mt-1" 
                            data-title="${escapeHtml(title)}" 
                            data-author="${escapeHtml(author)}" 
                            data-image="${escapeHtml(image)}" 
                            data-description="${escapeHtml(description)}">View Details</button>
                        <button class="btn btn-sm btn-outline-primary write-review-btn mt-1"
                            data-book-id="${book.id || title}"
                            data-title="${escapeHtml(title)}"
                            data-author="${escapeHtml(author)}">Write Review</button>
                    ` : ''}
                </div>
            </div>
        </div>
    `;
}
// ========== Authentication System ==========
function setupRegisterForm() {
    const registerForm = document.getElementById("registerForm");
    if (!registerForm) return;

    registerForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        auth.createUserWithEmailAndPassword(email, password)
            .then(() => {
                showAlert("Account created successfully!");
                redirectTo("dashboard.html");
            })
            .catch(err => showAlert(err.message));
    });
}

function setupLoginForm() {
    const loginForm = document.getElementById("loginForm");
    if (!loginForm) return;

    loginForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const email = document.getElementById("email").value;
        const password = document.getElementById("password").value;

        auth.signInWithEmailAndPassword(email, password)
            .then(() => redirectTo("dashboard.html"))
            .catch(err => showAlert(err.message));
    });
}

function setupGoogleSignIn() {
    const googleLoginBtn = document.getElementById("googleLoginBtn");
    const googleSignupBtn = document.getElementById("googleSignupBtn");

    function googleSignIn() {
        const provider = new firebase.auth.GoogleAuthProvider();
        auth.signInWithPopup(provider)
            .then(() => redirectTo("dashboard.html"))
            .catch(err => showAlert("Error: " + err.message));
    }

    googleLoginBtn?.addEventListener("click", googleSignIn);
    googleSignupBtn?.addEventListener("click", googleSignIn);
}

function setupLogout() {
    document.getElementById("logoutBtn")?.addEventListener("click", () => {
        auth.signOut().then(() => {
            showAlert("👋 Logged out successfully!");
            redirectTo("login.html");
        });
    });
}

function setupProtectedPages() {
    const protectedPages = [
        "dashboard.html", "mybooks.html", "readinglist.html", 
        "search.html", "bookshelf.html", "readingchallenge.html",
        "readinghistory.html"
    ];
    const current = getCurrentPage();
    if (!protectedPages.includes(current)) return;

    auth.onAuthStateChanged(user => {
        if (!user) redirectTo("login.html");
    });
}

// ========== Page-Specific Setups ==========
function setupSearchPage() {
    const searchForm = document.getElementById("searchForm");
    if (!searchForm) return;

    searchForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const query = document.getElementById("searchInput").value.trim();
        const resultsDiv = document.getElementById("searchResults");
        if (!resultsDiv) return;

        resultsDiv.innerHTML = "<p class='text-center'>🔍 Searching cozy corners for books...</p>";

        try {
            const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(query)}`);
            const data = await response.json();

            if (!data.items) {
                resultsDiv.innerHTML = `
                    <div class="text-center mt-5">
                        <img src="https://cdn-icons-png.flaticon.com/512/7476/7476040.png" width="90" class="mb-3" alt="No results">
                        <p style="color:#7b6a5e; font-size:1.1rem;">No results found. Try another cozy read ☕📖</p>
                    </div>`;
                return;
            }

            resultsDiv.style.display = "grid";
            resultsDiv.style.gridTemplateColumns = "repeat(auto-fill, minmax(180px, 1fr))";
            resultsDiv.style.gap = "18px";
            resultsDiv.innerHTML = data.items.map(book => createBookCard(book)).join("");
            attachBookCardEventListeners();
        } catch (err) {
            console.error("Search error:", err);
            resultsDiv.innerHTML = "<p>Error fetching books.</p>";
        }
    });
}

function attachBookCardEventListeners() {
    document.addEventListener('click', async function(e) {
        if (e.target.classList.contains('add-to-mybooks')) {
            const bookData = {
                title: e.target.dataset.title,
                author: e.target.dataset.author,
                image: e.target.dataset.image,
                description: e.target.dataset.description,
                pageCount: e.target.dataset.pagecount ? parseInt(e.target.dataset.pagecount) : null
            };
            await addBookToList(bookData, 'mybooks');
        }
        
        if (e.target.classList.contains('add-to-readinglist')) {
            const bookData = {
                title: e.target.dataset.title,
                author: e.target.dataset.author,
                image: e.target.dataset.image,
                description: e.target.dataset.description,
                pageCount: e.target.dataset.pagecount ? parseInt(e.target.dataset.pagecount) : null
            };
            await addBookToList(bookData, 'readinglist');
        }
    });
}

function setupDashboard() {
    if (getCurrentPage() !== "dashboard.html") return;

    auth.onAuthStateChanged(async (user) => {
        if (!user) return redirectTo("login.html");

        const featureBoxes = document.querySelectorAll(".feature-box");
        const shelfContainer = document.querySelector(".shelf");

        const [myBooksSnap, readingListSnap] = await Promise.all([
            db.collection("books").where("userId", "==", user.uid).where("listType", "==", "mybooks").get(),
            db.collection("books").where("userId", "==", user.uid).where("listType", "==", "readinglist").get()
        ]);

        if (shelfContainer) {
            shelfContainer.innerHTML = "";
            myBooksSnap.forEach(doc => {
                const book = doc.data();
                const bookCard = document.createElement("div");
                bookCard.classList.add("book-card");
                bookCard.innerHTML = `
                    <img src="${book.image}" alt="${book.title}">
                    <p class="title">${book.title}</p>
                    <p class="author">${book.author}</p>
                `;
                bookCard.addEventListener("click", () => {
                    localStorage.setItem("selectedBook", JSON.stringify(book));
                    redirectTo("bookdetail.html");
                });
                shelfContainer.appendChild(bookCard);
            });
        }

        const featureLinks = ["collections.html", "readinghistory.html", "readingchallenge.html"];
        featureBoxes.forEach((box, index) => {
            if (box && featureLinks[index]) {
                box.style.cursor = "pointer";
                box.addEventListener("click", () => redirectTo(featureLinks[index]));
            }
        });
    });
}

function setupCollectionsPage() {
    if (getCurrentPage() !== "collections.html") return;

    const genres = ["Fiction", "Fantasy", "Mystery", "Romance", "Historical", "Sci-Fi", "Cozy Reads", "Self-Help"];
    const genreContainer = document.getElementById("genreContainer");
    const booksContainer = document.getElementById("booksContainer");
    const selectedGenreTitle = document.getElementById("selectedGenreTitle");

    if (!genreContainer || !booksContainer || !selectedGenreTitle) return;

    genreContainer.innerHTML = genres.map(genre => 
        `<button class="btn btn-outline-danger genre-btn">${genre}</button>`
    ).join("");

    async function showBooks(genre) {
        selectedGenreTitle.textContent = genre;
        
        document.querySelectorAll(".genre-btn").forEach(btn => {
            btn.classList.toggle("btn-danger", btn.textContent === genre);
            btn.classList.toggle("btn-outline-danger", btn.textContent !== genre);
        });

        booksContainer.innerHTML = "<p>Loading books...</p>";

        try {
            const response = await fetch(`https://www.googleapis.com/books/v1/volumes?q=subject:${encodeURIComponent(genre)}&maxResults=12`);
            const data = await response.json();

            if (!data.items || data.items.length === 0) {
                booksContainer.innerHTML = `<p>No books found for "${genre}"</p>`;
                return;
            }

            booksContainer.innerHTML = data.items.map(book => {
                const info = book.volumeInfo;
                const amazonLink = getAmazonLink(info.title || 'Untitled', info.authors ? info.authors.join(', ') : 'Unknown Author');
                
                return `
                    <div class="book-card" 
                         data-title="${escapeHtml(info.title || 'Untitled')}" 
                         data-author="${escapeHtml(info.authors ? info.authors.join(', ') : 'Unknown Author')}" 
                         data-image="${escapeHtml(info.imageLinks?.thumbnail || 'https://via.placeholder.com/120x180?text=No+Cover')}" 
                         data-description="${escapeHtml(info.description || 'No description available.')}"
                    >
                        <img src="${info.imageLinks?.thumbnail || 'https://via.placeholder.com/120x180?text=No+Cover'}" alt="${escapeHtml(info.title || 'Untitled')}">
                        <p class="title">${escapeHtml(info.title || 'Untitled')}</p>
                        <p class="author">${escapeHtml(info.authors ? info.authors.join(', ') : 'Unknown Author')}</p>
                        <div class="mt-2">
                            <button class="btn btn-sm btn-outline-secondary show-details">Show Details</button>
                            <button class="btn btn-sm btn-outline-danger add-to-readinglist">Reading List</button>
                            <a href="${amazonLink}" target="_blank" class="btn btn-sm btn-warning">Buy</a>
                            <button class="btn btn-sm btn-outline-primary write-review-btn"
                                data-book-id="${book.id}"
                                data-title="${escapeHtml(info.title || 'Untitled')}"
                                data-author="${escapeHtml(info.authors ? info.authors.join(', ') : 'Unknown Author')}">
                                Review
                            </button>
                        </div>
                    </div>
                `;
            }).join("");

            attachBookCardEventListeners();
        } catch (err) {
            console.error("Collections error:", err);
            booksContainer.innerHTML = "<p>Error fetching books.</p>";
        }
    }

    document.querySelectorAll(".genre-btn").forEach(btn => {
        btn.addEventListener("click", () => showBooks(btn.textContent));
    });

    showBooks(genres[0]);
}

function setupBookDetailsPage() {
    if (!window.location.pathname.includes("bookDetails.html")) return;

    const book = JSON.parse(sessionStorage.getItem("selectedBook") || "{}");
    if (!book.title) {
        redirectTo("collections.html");
        return;
    }

    document.getElementById("bookTitle").textContent = book.title;
    document.getElementById("bookAuthor").textContent = `by ${book.author}`;
    document.getElementById("bookImage").src = book.image;
    document.getElementById("bookDescription").textContent = book.description;

    document.getElementById("addToMyBooksBtn")?.addEventListener("click", () => addBookToList(book, "mybooks"));
    document.getElementById("addToReadingListBtn")?.addEventListener("click", () => addBookToList(book, "readinglist"));
}

function setupBookshelfPage() {
    if (getCurrentPage() !== "bookshelf.html") return;

    const booksContainer = document.getElementById("booksContainer");
    const totalBooksEl = document.getElementById("totalBooks");
    const currentReadingEl = document.getElementById("currentReading");
    const completedBooksEl = document.getElementById("completedBooks");
    const avgRatingEl = document.getElementById("avgRating");

    if (!booksContainer) return;

    auth.onAuthStateChanged(user => {
        if (!user) return redirectTo("login.html");

        const q = db.collection("books").where("userId", "==", user.uid).orderBy("addedAt", "desc");

        q.onSnapshot(snapshot => {
            if (snapshot.empty) {
                booksContainer.innerHTML = `
                    <div class="col-12">
                        <div class="empty-shelf">
                            <img src="../images/empty-shelf.png" alt="Empty shelf">
                            <h5>Your bookshelf is waiting for its first story.</h5>
                            <p class="text-muted">Start building your collection by adding books from Search or Collections!</p>
                            <a href="search.html" class="btn btn-danger mt-3">Find Books</a>
                        </div>
                    </div>
                `;

                if (totalBooksEl) totalBooksEl.textContent = 0;
                if (currentReadingEl) currentReadingEl.textContent = 0;
                if (completedBooksEl) completedBooksEl.textContent = 0;
                if (avgRatingEl) avgRatingEl.textContent = "—";
                return;
            }

            const docs = snapshot.docs;
            const total = docs.length;
            let completed = 0;
            let currentlyReading = 0;
            let ratingSum = 0;
            let ratingCount = 0;

            const html = docs.map(doc => {
                const book = doc.data();
                const id = doc.id;
                const progress = typeof book.progress === "number" ? Math.min(100, Math.max(0, book.progress)) : 0;
                const amazonLink = getAmazonLink(book.title, book.author);

                if (progress === 100) completed++;
                else if (progress > 0) currentlyReading++;

                if (book.rating && !isNaN(book.rating)) {
                    ratingSum += Number(book.rating);
                    ratingCount++;
                }

                return `
                    <div class="col-lg-3 col-md-4 col-sm-6">
                        <div class="book-card" data-book-id="${id}" data-progress="${progress}" data-listtype="${book.listType || ''}">
                            <img src="${escapeHtml(book.image || '')}" alt="${escapeHtml(book.title || 'No title')}" class="book-cover" onerror="this.src='https://via.placeholder.com/140x210/FFF9F3/7b6a5e?text=No+Cover'">
                            <h4 class="book-title">${escapeHtml(book.title || 'Untitled')}</h4>
                            <p class="book-author">${escapeHtml(book.author || 'Unknown')}</p>
                            <div class="book-meta">
                                <span>${book.listType === 'mybooks' ? '📖 My Books' : '📚 Reading List'}</span>
                                <span>${book.pageCount ? escapeHtml(book.pageCount) + ' pages' : '— pages'}</span>
                            </div>
                            <div class="progress">
                                <div class="progress-bar" style="width: ${progress}%"></div>
                            </div>
                            <small>${progress === 100 ? 'Completed' : progress > 0 ? `${progress}% read` : 'Not started'}</small>
                            <div class="book-actions mt-3">
                                <button class="btn btn-danger btn-sm update-progress">Update Progress</button>
                                <button class="btn btn-outline-danger btn-sm show-details" 
                                    data-title="${escapeHtml(book.title || '')}"
                                    data-author="${escapeHtml(book.author || '')}"
                                    data-image="${escapeHtml(book.image || '')}"
                                    data-description="${escapeHtml(book.description || 'No description available.')}">
                                    Details
                                </button>
                                <a href="${amazonLink}" target="_blank" class="btn btn-warning btn-sm">Buy on Amazon</a>
                                <button class="btn btn-outline-primary btn-sm write-review-btn"
                                    data-book-id="${id}"
                                    data-title="${escapeHtml(book.title || '')}"
                                    data-author="${escapeHtml(book.author || '')}">
                                    Write Review
                                </button>
                                <button class="btn btn-outline-secondary btn-sm remove-book">Remove</button>
                            </div>
                        </div>
                    </div>
                `;
            }).join("");

            booksContainer.innerHTML = html;

            if (totalBooksEl) totalBooksEl.textContent = total;
            if (currentReadingEl) currentReadingEl.textContent = currentlyReading;
            if (completedBooksEl) completedBooksEl.textContent = completed;
            if (avgRatingEl) avgRatingEl.textContent = ratingCount ? (ratingSum / ratingCount).toFixed(1) : '—';

            setTimeout(() => attachBookshelfEventHandlers(booksContainer), 0);
        }, err => {
            console.error("Bookshelf realtime error:", err);
            booksContainer.innerHTML = `<div class="col-12 text-center py-5"><p class="text-danger">Error loading your bookshelf. Please refresh.</p></div>`;
        });
    });
}

function attachBookshelfEventHandlers(container) {
    container.querySelectorAll(".update-progress").forEach(btn => {
        btn.addEventListener("click", async function() {
            const bookCard = this.closest(".book-card");
            const bookId = bookCard.dataset.bookId;
            const current = bookCard.dataset.progress ? Number(bookCard.dataset.progress) : 0;
            
            let newProgress = prompt("Enter progress percentage (0-100):", String(current === 100 ? 100 : Math.min(100, current + 10)));
            if (newProgress === null) return;
            
            if (isNaN(newProgress)) {
                showAlert("Please enter a valid number (0-100).");
                return;
            }
            
            newProgress = Math.min(100, Math.max(0, parseInt(newProgress)));
            
            try {
                await db.collection("books").doc(bookId).update({ progress: newProgress });
                showAlert(`Progress updated to ${newProgress}%`);
            } catch (err) {
                console.error("Error updating progress:", err);
                showAlert("Error updating progress.");
            }
        });
    });

    container.querySelectorAll(".remove-book").forEach(btn => {
        btn.addEventListener("click", function() {
            const bookCard = this.closest(".book-card");
            const bookId = bookCard.dataset.bookId;
            const bookTitle = bookCard.querySelector(".book-title")?.textContent || "this book";
            
            if (!confirm(`Are you sure you want to remove "${bookTitle}" from your bookshelf?`)) return;
            
            db.collection("books").doc(bookId).delete()
                .then(() => showAlert(`"${bookTitle}" removed from your bookshelf.`))
                .catch(err => {
                    console.error("Error removing book:", err);
                    showAlert("Error removing book.");
                });
        });
    });

    container.querySelectorAll(".show-details").forEach(btn => {
        btn.addEventListener("click", function() {
            const book = {
                title: this.dataset.title,
                author: this.dataset.author,
                image: this.dataset.image,
                description: this.dataset.description
            };
            sessionStorage.setItem("selectedBook", JSON.stringify(book));
            redirectTo("bookDetails.html");
        });
    });
}

// ========== Modal System ==========
function setupModalSystem() {
    if (!document.getElementById("faereads-modal-style")) {
        const modalStyle = document.createElement("style");
        modalStyle.id = "faereads-modal-style";
        modalStyle.innerHTML = `
            .book-modal { position: fixed; inset:0; display:flex; align-items:center; justify-content:center; z-index:9999; }
            .modal-overlay { position:absolute; inset:0; background: rgba(0,0,0,0.35); backdrop-filter: blur(5px); }
            .modal-content { position: relative; background:#FFF9F3; border-radius:16px; padding:25px; max-width:400px; text-align:center; z-index:10; box-shadow:0 10px 30px rgba(75,58,47,0.25); }
            .modal-content img { width:140px; height:auto; border-radius:12px; margin-bottom:15px; }
            .book-hover-modal { position:absolute; z-index:9999; background:#FFF9F3; border-radius:16px; padding:15px; box-shadow:0 10px 25px rgba(75,58,47,0.2); width:220px; pointer-events:auto; }
            .book-hover-modal img { width:120px; height:auto; border-radius:10px; margin-bottom:8px; }
            .book-hover-modal h5 { font-size:1rem; margin-bottom:3px; }
            .book-hover-modal p { font-size:0.85rem; margin-bottom:5px; color:#4B3A2F; }
            .book-hover-modal .btn { font-size:0.75rem; margin-right:4px; margin-top:5px; }
        `;
        document.head.appendChild(modalStyle);
    }

    document.addEventListener("click", (e) => {
        if (e.target.classList.contains("show-details") || e.target.classList.contains("view-details")) {
            const card = e.target.closest(".book-card") || e.target.closest(".card");
            if (!card) return;
            
            const book = {
                title: card.dataset.title || e.target.dataset.title,
                author: card.dataset.author || e.target.dataset.author,
                image: card.dataset.image || e.target.dataset.image,
                description: card.dataset.description || e.target.dataset.description
            };
            
            createBookModal(book);
        }
        
        if (e.target.classList.contains("write-review-btn")) {
            const card = e.target.closest(".card") || e.target.closest(".book-card");
            if (!card) return;
            
            const book = {
                id: e.target.dataset.bookId,
                title: e.target.dataset.title,
                author: e.target.dataset.author
            };
            
            createReviewModal(book);
        }
    });

    if (getCurrentPage() === "collections.html") {
        setupCollectionsHover();
    }
}

function setupCollectionsHover() {
    const booksContainer = document.getElementById("booksContainer");
    if (!booksContainer) return;

    let hoverModal = null;
    let hoverTimeout = null;

    booksContainer.addEventListener("mouseover", (e) => {
        const card = e.target.closest(".book-card");
        if (!card) return;

        clearTimeout(hoverTimeout);
        const book = {
            title: card.dataset.title,
            author: card.dataset.author,
            image: card.dataset.image,
            description: card.dataset.description
        };
        hoverModal = createHoverModal(book, card);
    });

    booksContainer.addEventListener("mouseout", () => {
        hoverTimeout = setTimeout(() => {
            if (hoverModal) {
                hoverModal.remove();
                hoverModal = null;
            }
        }, 80);
    });
}

function createBookModal(book) {
    const amazonLink = getAmazonLink(book.title, book.author);
    
    const modal = document.createElement("div");
    modal.classList.add("book-modal");
    modal.innerHTML = `
        <div class="modal-overlay"></div>
        <div class="modal-content">
            <img src="${escapeHtml(book.image || '')}" alt="${escapeHtml(book.title || '')}">
            <h4>${escapeHtml(book.title || '')}</h4>
            <p><strong>by ${escapeHtml(book.author || '')}</strong></p>
            ${book.pageCount ? `<p class="text-muted">${book.pageCount} pages</p>` : ''}
            <p style="margin-top:10px; text-align:left;">${escapeHtml(book.description || '')}</p>
            <div class="mt-3">
                <button class="btn btn-sm btn-danger modal-mybooks" 
                        data-title="${escapeHtml(book.title || '')}"
                        data-author="${escapeHtml(book.author || '')}"
                        data-image="${escapeHtml(book.image || '')}"
                        data-description="${escapeHtml(book.description || '')}"
                        data-pagecount="${book.pageCount || ''}">Add to My Books</button>
                <button class="btn btn-sm btn-outline-danger modal-readinglist"
                        data-title="${escapeHtml(book.title || '')}"
                        data-author="${escapeHtml(book.author || '')}"
                        data-image="${escapeHtml(book.image || '')}"
                        data-description="${escapeHtml(book.description || '')}"
                        data-pagecount="${book.pageCount || ''}">Add to Reading List</button>
                <a href="${amazonLink}" target="_blank" class="btn btn-sm btn-warning">Buy on Amazon</a>
                <button class="btn btn-sm btn-outline-primary write-review-btn"
                    data-book-id="${book.id || book.title}"
                    data-title="${escapeHtml(book.title || '')}"
                    data-author="${escapeHtml(book.author || '')}">
                    Write Review
                </button>
                <button class="btn btn-sm btn-secondary close-modal mt-2">Close</button>
            </div>
        </div>
    `;
    document.body.appendChild(modal);

    modal.querySelector(".close-modal").addEventListener("click", () => modal.remove());
    modal.querySelector(".modal-overlay").addEventListener("click", () => modal.remove());

    modal.querySelector(".modal-mybooks").addEventListener("click", async () => {
        await addBookToList({
            title: book.title,
            author: book.author,
            image: book.image,
            description: book.description,
            pageCount: book.pageCount
        }, "mybooks");
    });

    modal.querySelector(".modal-readinglist").addEventListener("click", async () => {
        await addBookToList({
            title: book.title,
            author: book.author,
            image: book.image,
            description: book.description,
            pageCount: book.pageCount
        }, "readinglist");
    });

    modal.querySelector(".write-review-btn").addEventListener("click", () => {
        modal.remove();
        createReviewModal(book);
    });
}

function createHoverModal(book, card) {
    const amazonLink = getAmazonLink(book.title, book.author);
    
    const hoverModal = document.createElement("div");
    hoverModal.classList.add("book-hover-modal");
    hoverModal.innerHTML = `
        <div class="hover-content">
            <img src="${escapeHtml(book.image || '')}" alt="${escapeHtml(book.title || '')}">
            <h5>${escapeHtml(book.title || '')}</h5>
            <p><strong>by ${escapeHtml(book.author || '')}</strong></p>
            <div class="mt-2">
                <button class="btn btn-sm btn-danger hover-mybooks">My Books</button>
                <button class="btn btn-sm btn-outline-danger hover-readinglist">Reading List</button>
                <a href="${amazonLink}" target="_blank" class="btn btn-sm btn-warning">Buy</a>
            </div>
        </div>
    `;
    document.body.appendChild(hoverModal);

    const rect = card.getBoundingClientRect();
    hoverModal.style.top = `${rect.bottom + window.scrollY + 5}px`;
    hoverModal.style.left = `${rect.left + window.scrollX}px`;

    hoverModal.querySelector(".hover-mybooks").addEventListener("click", async () => {
        await addBookToList({
            title: book.title,
            author: book.author,
            image: book.image,
            description: book.description
        }, "mybooks");
    });

    hoverModal.querySelector(".hover-readinglist").addEventListener("click", async () => {
        await addBookToList({
            title: book.title,
            author: book.author,
            image: book.image,
            description: book.description
        }, "readinglist");
    });

    return hoverModal;
}

// ========== Reading Challenges System ==========
function setupReadingChallengesPage() {
    if (getCurrentPage() !== "readingchallenge.html") return;

    auth.onAuthStateChanged(user => {
        if (!user) {
            window.location.href = 'login.html';
            return;
        }
        initializeReadingChallenges(user);
    });
}

async function initializeReadingChallenges(user) {
    const monthlyChallenges = {
        'march-2024': {
            title: 'Spring Reading Blossom',
            description: 'Welcome spring with these blooming good reads!',
            prompts: [
                'A book with flowers on the cover',
                'A coming-of-age story',
                'A book set in a garden or nature',
                'A novel about new beginnings',
                'A book with a green cover'
            ],
            goal: 3,
            badge: '🌸',
            month: 'March 2024'
        },
        'april-2024': {
            title: 'April Showers of Stories',
            description: 'Cozy up with books perfect for rainy days!',
            prompts: [
                'A book with rain on the cover',
                'A cozy mystery novel',
                'A story about friendship',
                'A book you can read in one sitting',
                'A novel with blue tones on the cover'
            ],
            goal: 3,
            badge: '🌧️',
            month: 'April 2024'
        },
        'may-2024': {
            title: 'May Magic & Mystery',
            description: 'Discover enchanting tales and mysterious adventures!',
            prompts: [
                'A fantasy novel with magic',
                'A mystery or thriller',
                'A book with a moon on the cover',
                'A story involving a secret',
                'A novel with purple cover art'
            ],
            goal: 3,
            badge: '🔮',
            month: 'May 2024'
        }
    };

    try {
        const userProgress = await getUserReadingChallenges(user.uid);
        renderReadingChallenges(monthlyChallenges, userProgress, user.uid);
    } catch (error) {
        console.error('Error initializing challenges:', error);
        renderReadingChallenges(monthlyChallenges, {}, user.uid);
    }
}

async function getUserReadingChallenges(userId) {
    try {
        const snapshot = await db.collection('readingChallenges')
            .where('userId', '==', userId)
            .get();
        
        if (!snapshot.empty) {
            return snapshot.docs[0].data().userProgress || {};
        }
        
        await initializeUserReadingChallenges(userId);
        return {};
    } catch (error) {
        console.error('Error getting reading challenges:', error);
        return {};
    }
}

async function initializeUserReadingChallenges(userId) {
    try {
        const challengeData = {
            userId: userId,
            userProgress: {},
            createdAt: firebase.firestore.FieldValue.serverTimestamp(),
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        };
        
        await db.collection('readingChallenges').add(challengeData);
    } catch (error) {
        console.error('Error initializing user challenges:', error);
    }
}

async function updateReadingChallengeProgress(userId, monthKey, promptIndex, completed, bookId = null) {
    try {
        const snapshot = await db.collection('readingChallenges')
            .where('userId', '==', userId)
            .get();
        
        if (snapshot.empty) {
            await initializeUserReadingChallenges(userId);
            return;
        }
        
        const challengeDoc = snapshot.docs[0];
        const currentData = challengeDoc.data();
        const userProgress = currentData.userProgress || {};
        
        if (!userProgress[monthKey]) {
            userProgress[monthKey] = {
                prompts: new Array(5).fill(false),
                completedBooks: {}
            };
        }
        
        userProgress[monthKey].prompts[promptIndex] = completed;
        
        if (bookId) {
            if (completed) {
                userProgress[monthKey].completedBooks[promptIndex] = bookId;
            } else {
                delete userProgress[monthKey].completedBooks[promptIndex];
            }
        }
        
        await db.collection('readingChallenges').doc(challengeDoc.id).update({
            userProgress: userProgress,
            updatedAt: firebase.firestore.FieldValue.serverTimestamp()
        });
        
        return true;
    } catch (error) {
        console.error('Error updating challenge progress:', error);
        return false;
    }
}

async function getUserBooks(userId) {
    try {
        const snapshot = await db.collection('books')
            .where('userId', '==', userId)
            .where('listType', '==', 'mybooks')
            .get();
        
        return snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        }));
    } catch (error) {
        console.error('Error getting user books:', error);
        return [];
    }
}

function createPromptModal(prompt, promptIndex, monthKey, currentCompleted, user) {
    const modal = document.createElement('div');
    modal.classList.add('book-modal');
    
    modal.innerHTML = `
        <div class="modal-overlay"></div>
        <div class="modal-content" style="max-width:500px;">
            <div class="modal-header" style="border-bottom:1px solid #E6D5C3;">
                <h4>Complete Reading Prompt</h4>
                <button class="btn-close close-modal"></button>
            </div>
            
            <div class="modal-body">
                <p class="mb-3"><strong>"${prompt}"</strong></p>
                
                <div class="mb-4">
                    <label class="form-label"><strong>Select a book from your collection:</strong></label>
                    <select id="bookSelection" class="form-select" style="border-radius:10px; border:1px solid #E6D5C3;">
                        <option value="">-- Choose a book --</option>
                    </select>
                    <small class="text-muted">Only books from your "My Books" collection are shown</small>
                </div>
                
                <div class="d-flex gap-2 mb-3">
                    <button id="findBooksBtn" class="btn btn-outline-danger flex-fill">
                        🔍 Find Books for This Prompt
                    </button>
                </div>
                
                <div class="d-flex gap-2">
                    <button id="markWithoutBook" class="btn btn-outline-secondary flex-fill">
                        ✅ Mark Anyway (No Book)
                    </button>
                    <button id="cancelBtn" class="btn btn-secondary">Cancel</button>
                </div>
            </div>
        </div>
    `;

    document.body.appendChild(modal);
    setupPromptModal(modal, prompt, promptIndex, monthKey, currentCompleted, user);
    return modal;
}

async function setupPromptModal(modal, prompt, promptIndex, monthKey, currentCompleted, user) {
    const bookSelection = modal.querySelector('#bookSelection');
    const findBooksBtn = modal.querySelector('#findBooksBtn');
    const markWithoutBook = modal.querySelector('#markWithoutBook');
    const cancelBtn = modal.querySelector('#cancelBtn');
    const closeBtn = modal.querySelector('.close-modal');
    const overlay = modal.querySelector('.modal-overlay');
    
    const userBooks = await getUserBooks(user.uid);
    
    userBooks.forEach(book => {
        const option = document.createElement('option');
        option.value = book.id;
        option.textContent = `${book.title} by ${book.author}`;
        bookSelection.appendChild(option);
    });
    
    findBooksBtn.addEventListener('click', () => {
        const searchQuery = encodeURIComponent(prompt);
        window.location.href = `search.html?q=${searchQuery}`;
    });
    
    bookSelection.addEventListener('change', async () => {
        if (bookSelection.value) {
            const success = await updateReadingChallengeProgress(
                user.uid, 
                monthKey, 
                promptIndex, 
                true, 
                bookSelection.value
            );
            
            if (success) {
                showAlert('Prompt completed with book! 📚');
                modal.remove();
                initializeReadingChallenges(user);
            } else {
                showAlert('Error updating progress. Please try again.');
            }
        }
    });
    
    markWithoutBook.addEventListener('click', async () => {
        const success = await updateReadingChallengeProgress(
            user.uid, 
            monthKey, 
            promptIndex, 
            true
        );
        
        if (success) {
            showAlert('Prompt marked as completed! ✅');
            modal.remove();
            initializeReadingChallenges(user);
        } else {
            showAlert('Error updating progress. Please try again.');
        }
    });
    
    cancelBtn.addEventListener('click', () => modal.remove());
    closeBtn.addEventListener('click', () => modal.remove());
    overlay.addEventListener('click', () => modal.remove());
}

function renderReadingChallenges(challenges, userProgress, userId) {
    const challengesContainer = document.getElementById('challengesContainer');
    const completedChallengesContainer = document.getElementById('completedChallengesContainer');
    const completedChallengesSection = document.getElementById('completedChallengesSection');
    const currentMonthElement = document.getElementById('currentMonth');
    
    if (!challengesContainer) return;
    
    const currentDate = new Date();
    const monthNames = ["January", "February", "March", "April", "May", "June", 
                       "July", "August", "September", "October", "November", "December"];
    const currentMonthKey = `${monthNames[currentDate.getMonth()].toLowerCase()}-${currentDate.getFullYear()}`;
    
    if (currentMonthElement) {
        currentMonthElement.textContent = `${monthNames[currentDate.getMonth()]} ${currentDate.getFullYear()}`;
    }
    
    challengesContainer.innerHTML = '';
    
    let hasCompletedChallenges = false;
    const completedChallenges = [];
    
    if (challenges[currentMonthKey]) {
        const challenge = challenges[currentMonthKey];
        const progress = userProgress[currentMonthKey] || { prompts: new Array(5).fill(false), completedBooks: {} };
        const completedCount = progress.prompts.filter(Boolean).length;
        const isCompleted = completedCount >= challenge.goal;
        
        const challengeCard = document.createElement('div');
        challengeCard.className = 'challenge-card';
        challengeCard.innerHTML = `
            <div class="challenge-header">
                <h5 style="font-family:'Playfair Display',serif; color:#4B3A2F; margin:0;">${challenge.title}</h5>
                <div class="challenge-badge">${challenge.month}</div>
            </div>
            
            <p class="text-muted">${challenge.description}</p>
            
            <div class="progress-container">
                <div class="progress-bar" style="width: ${Math.min((completedCount / challenge.goal) * 100, 100)}%"></div>
            </div>
            
            <div class="challenge-stats">
                <span>Progress: <span class="book-count">${completedCount}/${challenge.goal}</span> prompts</span>
                <span>${isCompleted ? '🎉 Completed!' : `${challenge.goal - completedCount} to go`}</span>
            </div>

            <h6 class="mt-4 mb-3" style="color:#4B3A2F;">Reading Prompts:</h6>
            <ul class="prompt-list">
                ${challenge.prompts.map((prompt, index) => {
                    const isCompleted = progress.prompts[index];
                    const completedBook = progress.completedBooks ? progress.completedBooks[index] : null;
                    
                    return `
                        <li class="prompt-item ${isCompleted ? 'completed' : ''}">
                            <div class="prompt-checkbox ${isCompleted ? 'checked' : ''}" 
                                 data-prompt-index="${index}"
                                 data-month-key="${currentMonthKey}"
                                 style="cursor: pointer;">
                                ${isCompleted ? '✓' : ''}
                            </div>
                            <span>${prompt}</span>
                            ${completedBook ? '<small class="text-success ms-2">📚</small>' : ''}
                        </li>
                    `;
                }).join('')}
            </ul>

            ${isCompleted ? `
                <div class="text-center mt-4">
                    <div class="achievement-badge">${challenge.badge}</div>
                    <p class="text-success" style="font-weight:600;">Challenge Completed! 🎊</p>
                    <small class="text-muted">You've earned the ${challenge.title} badge!</small>
                </div>
            ` : ''}
        `;
        
        challengeCard.querySelectorAll('.prompt-checkbox').forEach(checkbox => {
            checkbox.addEventListener('click', function() {
                const promptIndex = parseInt(this.dataset.promptIndex);
                const monthKey = this.dataset.monthKey;
                const currentlyCompleted = this.classList.contains('checked');
                const user = auth.currentUser;
                
                if (currentlyCompleted) {
                    updateReadingChallengeProgress(user.uid, monthKey, promptIndex, false)
                        .then(success => {
                            if (success) {
                                showAlert('Prompt unchecked.');
                                initializeReadingChallenges(user);
                            }
                        });
                } else {
                    createPromptModal(
                        challenges[monthKey].prompts[promptIndex],
                        promptIndex,
                        monthKey,
                        currentlyCompleted,
                        user
                    );
                }
            });
        });
        
        challengesContainer.appendChild(challengeCard);
        
        if (isCompleted) {
            completedChallenges.push({
                month: challenge.month,
                challenge: challenge,
                completedCount: completedCount
            });
            hasCompletedChallenges = true;
        }
    }
    
    const upcomingChallenges = Object.entries(challenges)
        .filter(([key]) => key !== currentMonthKey)
        .map(([key, challenge]) => ({ key, challenge }));
    
    if (upcomingChallenges.length > 0) {
        const upcomingSection = document.createElement('div');
        upcomingSection.className = 'mt-5';
        upcomingSection.innerHTML = `
            <h4 style="font-family:'Playfair Display',serif; color:#4B3A2F;">Upcoming Challenges</h4>
            <p class="text-muted">Future reading adventures waiting for you!</p>
            <div class="row">
                ${upcomingChallenges.map(({ key, challenge }) => `
                    <div class="col-md-6 col-lg-4 mb-3">
                        <div class="challenge-card" style="opacity:0.7;">
                            <div class="challenge-header">
                                <h6 style="font-family:'Playfair Display',serif; color:#4B3A2F; margin:0;">${challenge.title}</h6>
                                <div class="challenge-badge" style="background:#A6B49C;">${challenge.month}</div>
                            </div>
                            <p class="text-muted small">${challenge.description}</p>
                            <div class="text-center">
                                <div style="font-size:2rem;">${challenge.badge}</div>
                                <small class="text-muted">Coming soon</small>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        `;
        challengesContainer.appendChild(upcomingSection);
    }
    
    if (hasCompletedChallenges && completedChallengesSection && completedChallengesContainer) {
        completedChallengesSection.style.display = 'block';
        completedChallengesContainer.innerHTML = completedChallenges.map(({ month, challenge, completedCount }) => `
            <div class="col-md-6 col-lg-4 mb-3">
                <div class="challenge-card" style="opacity:0.9;">
                    <div class="challenge-header">
                        <h6 style="font-family:'Playfair Display',serif; color:#4B3A2F; margin:0;">${challenge.title}</h6>
                        <div class="challenge-badge" style="background:#7b6a5e;">${month}</div>
                    </div>
                    <div class="text-center">
                        <div class="achievement-badge" style="background:linear-gradient(135deg, #7b6a5e, #4B3A2F);">${challenge.badge}</div>
                        <p class="text-success" style="font-weight:600;">Completed with ${completedCount}/${challenge.goal} prompts! 🎉</p>
                        <small class="text-muted">"${challenge.description}"</small>
                    </div>
                </div>
            </div>
        `).join('');
    } else if (completedChallengesSection) {
        completedChallengesSection.style.display = 'none';
    }
}

// ========== Reading History Page ==========
function setupReadingHistoryPage() {
    if (getCurrentPage() !== "readinghistory.html") return;
    console.log("Reading History page loaded");
}// Progress Tracking Functions
class ProgressTracker {
    // Update book progress
    static async updateBookProgress(bookId, progress, status = null) {
        const user = firebase.auth().currentUser;
        if (!user) return false;

        try {
            const updateData = {
                progress: progress,
                updatedAt: firebase.firestore.FieldValue.serverTimestamp()
            };

            if (status) {
                updateData.status = status;
            }

            // Add to history
            if (progress > 0) {
                updateData.lastProgressUpdate = new Date();
            }

            await firebase.firestore().collection('books').doc(bookId).update(updateData);
            
            // Show success notification
            this.showProgressNotification(progress, status);
            return true;
        } catch (error) {
            console.error('Error updating progress:', error);
            this.showNotification('Error updating progress', 'error');
            return false;
        }
    }

    // Quick status updates
    static async markAsReading(bookId) {
        return this.updateBookProgress(bookId, 10, 'reading');
    }

    static async markAsCompleted(bookId) {
        return this.updateBookProgress(bookId, 100, 'completed');
    }

    static async updatePageProgress(bookId, currentPage, totalPages) {
        const progress = Math.round((currentPage / totalPages) * 100);
        return this.updateBookProgress(bookId, progress, 'reading');
    }

    static showProgressNotification(progress, status) {
        let message = '';
        let icon = '📖';

        if (status === 'completed') {
            message = '🎉 Book completed! Congratulations!';
            icon = '🎉';
        } else if (status === 'reading') {
            message = `📚 Now reading! Progress: ${progress}%`;
            icon = '📚';
        } else if (progress === 100) {
            message = '🎉 Book completed!';
            icon = '🎉';
        } else {
            message = `📖 Progress updated: ${progress}%`;
        }

        this.showNotification(`${icon} ${message}`, 'success');
    }

    static showNotification(message, type = 'info') {
        // Use your existing notification system
        if (typeof showNotification === 'function') {
            showNotification(message, type);
        } else {
            alert(message);
        }
    }
}

// Make it globally available
window.ProgressTracker = ProgressTracker;

// ========== Application Initialization ==========
document.addEventListener("DOMContentLoaded", () => {
    setupRegisterForm();
    setupLoginForm();
    setupGoogleSignIn();
    setupLogout();
    setupProtectedPages();

    setupSearchPage();
    setupDashboard();
    setupCollectionsPage();
    setupBookDetailsPage();
    setupBookshelfPage();
    setupReadingChallengesPage();
    setupReadingHistoryPage();

    setupModalSystem();
    attachBookCardEventListeners();
});
document.addEventListener('DOMContentLoaded', function() {
    const auth = firebase.auth();
    const db = firebase.firestore();
    
    // DOM Elements
    const booksContainer = document.getElementById('booksContainer');
    const emptyShelfMessage = document.getElementById('emptyShelfMessage');
    const totalBooksEl = document.getElementById('totalBooks');
    const currentReadingEl = document.getElementById('currentReading');
    const completedBooksEl = document.getElementById('completedBooks');
    const avgRatingEl = document.getElementById('avgRating');
    const seasonalHeader = document.getElementById('seasonalHeader');
    const seasonalDecor = document.getElementById('seasonalDecor');
    const seasonIcon = document.getElementById('seasonIcon');
    const seasonalTitle = document.getElementById('seasonalTitle');
    const seasonalSubtitle = document.getElementById('seasonalSubtitle');
    const seasonalTip = document.getElementById('seasonalTip');
    const seasonalRecs = document.getElementById('seasonalRecs');
    const recsGrid = document.getElementById('recsGrid');
    const seasonalBookRecs = document.getElementById('seasonalBookRecs');
    const currentChallenge = document.getElementById('currentChallenge');
    const challengesContent = document.getElementById('challengesContent');
    const toggleChallenges = document.getElementById('toggleChallenges');

    // Seasonal Data
    const seasons = {
        'spring': { 
            months: [2, 3, 4], 
            icon: '🌸', 
            name: 'Spring',
            tip: 'Perfect time for new beginnings and growth stories!',
            bookRecs: 'Try "The Secret Garden" or "Where the Crawdads Sing" for spring vibes.',
            color: 'spring'
        },
        'summer': { 
            months: [5, 6, 7], 
            icon: '☀️', 
            name: 'Summer',
            tip: 'Long days are great for adventure series and beach reads!',
            bookRecs: 'Perfect for "The Summer I Turned Pretty" or "Beach Read".',
            color: 'summer'
        },
        'autumn': { 
            months: [8, 9, 10], 
            icon: '🍂', 
            name: 'Autumn',
            tip: 'Cozy up with mysteries and atmospheric novels!',
            bookRecs: 'Try "The Night Circus" or "Practical Magic" for autumn magic.',
            color: 'autumn'
        },
        'winter': { 
            months: [11, 0, 1], 
            icon: '❄️', 
            name: 'Winter',
            tip: 'Perfect for long, immersive fantasy series by the fireplace!',
            bookRecs: 'Cozy up with "Harry Potter" or "The Bear and the Nightingale".',
            color: 'winter'
        }
    };

    // Initialize
    function initBookshelf() {
        applySeasonalTheme();
        setupEventListeners();
        loadBookshelf();
        loadReadingChallenges();
    }

    // Apply seasonal theme
    function applySeasonalTheme() {
        const currentDate = new Date();
        const currentMonth = currentDate.getMonth();
        let currentSeason = 'spring';

        for (const [season, data] of Object.entries(seasons)) {
            if (data.months.includes(currentMonth)) {
                currentSeason = season;
                break;
            }
        }

        const seasonData = seasons[currentSeason];
        
        // Apply seasonal styles
        seasonalHeader.classList.add(seasonData.color);
        seasonIcon.textContent = seasonData.icon;
        seasonalTip.textContent = seasonData.tip;
        seasonalBookRecs.textContent = seasonData.bookRecs;
        
        // Update seasonal recommendations title
        document.querySelector('#seasonalRecs h5').innerHTML = `${seasonData.icon} ${seasonData.name} Picks`;
    }

    // Setup event listeners
    function setupEventListeners() {
        // Filter buttons
        document.querySelectorAll('.filter-buttons .btn').forEach(btn => {
            btn.addEventListener('click', function() {
                document.querySelectorAll('.filter-buttons .btn').forEach(b => {
                    b.classList.remove('active', 'btn-danger');
                    b.classList.add('btn-outline-secondary');
                });
                this.classList.add('active', 'btn-danger');
                this.classList.remove('btn-outline-secondary');
                
                const filter = this.dataset.filter;
                filterBooks(filter);
            });
        });

        // Collapse challenges
        toggleChallenges.addEventListener('click', function() {
            const isCollapsed = challengesContent.style.display === 'none';
            challengesContent.style.display = isCollapsed ? 'block' : 'none';
            this.textContent = isCollapsed ? '−' : '+';
        });
    }

    // Load bookshelf
    function loadBookshelf() {
        const user = auth.currentUser;
        if (!user) {
            window.location.href = 'login.html';
            return;
        }

        const unsubscribe = db.collection("books")
            .where("userId", "==", user.uid)
            .orderBy("addedAt", "desc")
            .onSnapshot(snapshot => {
                if (snapshot.empty) {
                    showEmptyState();
                    return;
                }

                const books = [];
                let total = 0;
                let currentlyReading = 0;
                let completed = 0;
                let ratingSum = 0;
                let ratingCount = 0;

                snapshot.forEach(doc => {
                    const book = {
                        id: doc.id,
                        ...doc.data()
                    };
                    books.push(book);
                    
                    // Update stats
                    total++;
                    const progress = book.progress || 0;
                    if (progress === 100) {
                        completed++;
                    } else if (progress > 0) {
                        currentlyReading++;
                    }
                    
                    if (book.rating && !isNaN(book.rating)) {
                        ratingSum += Number(book.rating);
                        ratingCount++;
                    }
                });

                // Update stats
                totalBooksEl.textContent = total;
                currentReadingEl.textContent = currentlyReading;
                completedBooksEl.textContent = completed;
                avgRatingEl.textContent = ratingCount ? (ratingSum / ratingCount).toFixed(1) : '—';

                // Render books
                renderBooks(books);
                loadSeasonalRecommendations();
            }, error => {
                console.error("Error loading bookshelf:", error);
                showEmptyState();
            });

        return unsubscribe;
    }

    // Show empty state
    function showEmptyState() {
        booksContainer.innerHTML = `
            <div class="col-12">
                <div class="empty-shelf">
                    <img src="../images/empty-shelf.png" alt="Empty shelf">
                    <h5>Your bookshelf is dreaming of stories...</h5>
                    <p class="text-muted">Every empty space is waiting for an adventure</p>
                    <a href="search.html" class="btn btn-danger mt-3">🌻 Plant Your First Book 🌻</a>
                </div>
            </div>
        `;
        
        // Reset stats
        totalBooksEl.textContent = '0';
        currentReadingEl.textContent = '0';
        completedBooksEl.textContent = '0';
        avgRatingEl.textContent = '—';
    }

    // Render books grid
    function renderBooks(books) {
        booksContainer.innerHTML = books.map(book => `
            <div class="col-lg-4 col-md-6 col-sm-12" data-book-status="${getBookStatus(book)}">
                <div class="book-card" data-book-id="${book.id}">
                    ${book.challengeMatch ? '<div class="challenge-badge" title="Completes reading challenge">🎯</div>' : ''}
                    
                    <img src="${escapeHtml(book.image || 'https://via.placeholder.com/140x210/FFF9F3/7b6a5e?text=No+Cover')}" 
                         alt="${escapeHtml(book.title || 'No title')}" 
                         class="book-cover">
                    
                    <h6 class="book-title">${escapeHtml(book.title || 'Untitled')}</h6>
                    
                    <p class="book-author">${escapeHtml(book.author || 'Unknown Author')}</p>
                    
                    <div class="book-meta mb-3">
                        <span class="badge ${book.listType === 'mybooks' ? 'bg-danger' : 'bg-secondary'} mb-2">
                            ${book.listType === 'mybooks' ? '📖 My Books' : '📚 Reading List'}
                        </span>
                        <br>
                        <span class="text-muted small">
                            ${book.pageCount ? escapeHtml(book.pageCount) + ' pages' : '— pages'}
                        </span>
                    </div>
                    
                    <!-- Progress Bar -->
                    <div class="progress mb-2">
                        <div class="progress-bar bg-success" 
                             style="width: ${book.progress || 0}%"
                             role="progressbar">
                        </div>
                    </div>
                    <small class="text-muted d-block mb-3">
                        ${book.progress === 100 ? '✅ Completed' : book.progress > 0 ? `📖 ${book.progress}% read` : '💤 Not started'}
                    </small>
                    
                    <!-- Rating -->
                    ${book.rating ? `
                        <div class="mb-3">
                            ${createRatingStars(book.rating, false, 'sm')}
                        </div>
                    ` : ''}
                    
                    <!-- Actions -->
                    <div class="book-actions">
                        <button class="btn btn-danger btn-sm update-progress mb-1">
                            Update Progress
                        </button>
                        <button class="btn btn-outline-danger btn-sm show-details mb-1"
                            data-title="${escapeHtml(book.title || '')}"
                            data-author="${escapeHtml(book.author || '')}"
                            data-image="${escapeHtml(book.image || '')}"
                            data-description="${escapeHtml(book.description || 'No description available.')}">
                            Details
                        </button>
                        ${book.listType === 'mybooks' ? `
                            <button class="btn btn-outline-primary btn-sm write-review-btn mb-1"
                                data-book-id="${book.id}"
                                data-title="${escapeHtml(book.title || '')}"
                                data-author="${escapeHtml(book.author || '')}">
                                Write Review
                            </button>
                        ` : ''}
                        <button class="btn btn-outline-secondary btn-sm remove-book mb-1">
                            Remove
                        </button>
                    </div>
                </div>
            </div>
        `).join('');

        attachBookshelfEventHandlers();
    }

    // Filter books
    function filterBooks(filter) {
        const allBooks = booksContainer.querySelectorAll('[data-book-status]');
        
        allBooks.forEach(book => {
            if (filter === 'all' || book.dataset.bookStatus === filter) {
                book.style.display = 'block';
            } else {
                book.style.display = 'none';
            }
        });
    }

    // Get book status
    function getBookStatus(book) {
        const progress = book.progress || 0;
        if (progress === 100) return 'completed';
        if (progress > 0) return 'reading';
        return 'want';
    }

    // Load seasonal recommendations
    async function loadSeasonalRecommendations() {
        const seasonalBooks = {
            'spring': [
                { title: 'The Secret Garden', author: 'Frances Hodgson Burnett', image: 'https://covers.openlibrary.org/b/id/10574948-M.jpg' },
                { title: 'Where the Crawdads Sing', author: 'Delia Owens', image: 'https://covers.openlibrary.org/b/id/12645364-M.jpg' }
            ],
            'summer': [
                { title: 'The Summer I Turned Pretty', author: 'Jenny Han', image: 'https://covers.openlibrary.org/b/id/12880057-M.jpg' },
                { title: 'Beach Read', author: 'Emily Henry', image: 'https://covers.openlibrary.org/b/id/12934814-M.jpg' }
            ],
            'autumn': [
                { title: 'The Night Circus', author: 'Erin Morgenstern', image: 'https://covers.openlibrary.org/b/id/12645362-M.jpg' },
                { title: 'Practical Magic', author: 'Alice Hoffman', image: 'https://covers.openlibrary.org/b/id/12645363-M.jpg' }
            ],
            'winter': [
                { title: 'Harry Potter', author: 'J.K. Rowling', image: 'https://covers.openlibrary.org/b/id/10574949-M.jpg' },
                { title: 'The Bear and the Nightingale', author: 'Katherine Arden', image: 'https://covers.openlibrary.org/b/id/12645365-M.jpg' }
            ]
        };

        const currentSeason = Object.keys(seasons).find(season => 
            seasons[season].months.includes(new Date().getMonth())
        );

        const books = seasonalBooks[currentSeason] || [];
        
        recsGrid.innerHTML = books.map(book => `
            <div class="rec-book" onclick="searchBook('${book.title}')">
                <img src="${book.image}" alt="${book.title}">
                <div class="title">${book.title}</div>
                <div class="author">${book.author}</div>
            </div>
        `).join('');
    }

    // Load reading challenges
    async function loadReadingChallenges() {
        const user = auth.currentUser;
        if (!user) return;

        try {
            const challengeDoc = await db.collection('readingChallenges').doc(user.uid).get();
            if (!challengeDoc.exists) return;

            const userProgress = challengeDoc.data().userProgress || {};
            const currentMonthKey = getCurrentMonthKey();
            const currentChallengeData = userProgress[currentMonthKey];

            if (!currentChallengeData) {
                currentChallenge.innerHTML = '<p class="text-muted">No active challenges</p>';
                return;
            }

            // This would be connected to your actual challenges data
            // For now, showing sample data
            currentChallenge.innerHTML = `
                <div class="challenge-item">
                    <span class="challenge-status">✅</span>
                    <div class="challenge-text">
                        <div>Book with flowers</div>
                        <div class="matched-book">→ The Language of Flowers</div>
                    </div>
                </div>
                <div class="challenge-item">
                    <span class="challenge-status">📖</span>
                    <div class="challenge-text">
                        <div>Book set in nature (45%)</div>
                        <div class="matched-book">→ Where the Crawdads Sing</div>
                    </div>
                </div>
                <div class="challenge-item">
                    <span class="challenge-status">⏳</span>
                    <div class="challenge-text">
                        <div>Novel about new beginnings</div>
                    </div>
                </div>
            `;
        } catch (error) {
            console.error('Error loading challenges:', error);
        }
    }

    // Utility functions
    function getCurrentMonthKey() {
        const currentDate = new Date();
        const monthNames = ["january", "february", "march", "april", "may", "june", 
                           "july", "august", "september", "october", "november", "december"];
        const currentMonthNum = currentDate.getMonth();
        const currentYear = currentDate.getFullYear();
        return `${monthNames[currentMonthNum]}-${currentYear}`;
    }

    function escapeHtml(str = "") {
        return String(str).replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }

    function createRatingStars(rating = 0, interactive = false, size = 'sm') {
        const starSize = size === 'sm' ? '16px' : '20px';
        let starsHTML = '';
        
        for (let i = 1; i <= 5; i++) {
            const filled = i <= rating;
            starsHTML += `
                <span style="font-size:${starSize}; color: ${filled ? '#ffc107' : '#ddd'};">
                    ★
                </span>
            `;
        }
        return `<div class="rating-stars" style="display:inline-block;">${starsHTML}</div>`;
    }

    // Search book function for recommendations
    window.searchBook = function(bookTitle) {
        window.location.href = `search.html?q=${encodeURIComponent(bookTitle)}`;
    };

    // Attach event handlers 
    function attachBookshelfEventHandlers() {
       function attachBookshelfEventHandlers() {
    const updateButtons = document.querySelectorAll('.update-progress');
    const removeButtons = document.querySelectorAll('.remove-book');

    let selectedBookId = null;
    const progressInput = document.getElementById('progressInput');
    const saveBtn = document.getElementById('saveProgressBtn');

    // OPEN MODAL
    updateButtons.forEach(btn => {
        btn.addEventListener('click', function() {
            const bookCard = this.closest('.book-card');
            selectedBookId = bookCard.dataset.bookId;

            const modal = new bootstrap.Modal(document.getElementById('updateProgressModal'));
            modal.show();
        });
    });

    // SAVE PROGRESS
    saveBtn.addEventListener('click', async function () {
        const newProgress = Number(progressInput.value);

        if (newProgress < 0 || newProgress > 100 || isNaN(newProgress)) {
            alert("Please enter a value between 0 and 100");
            return;
        }

        try {
            await firebase.firestore()
                .collection("books")
                .doc(selectedBookId)
                .update({ progress: newProgress });

            // reload bookshelf to update UI
            loadBookshelf();

            const modalEl = document.getElementById('updateProgressModal');
            const modalInstance = bootstrap.Modal.getInstance(modalEl);
            modalInstance.hide();

        } catch (error) {
            console.error("Error updating progress:", error);
        }
    });

    // REMOVE BOOK
    removeButtons.forEach(btn => {
        btn.addEventListener('click', async function() {
            const bookCard = this.closest('.book-card');
            const bookId = bookCard.dataset.bookId;

            await firebase.firestore()
                .collection("books")
                .doc(bookId)
                .delete();
        });
    });
}
    }

    // Initialize when user is authenticated
    auth.onAuthStateChanged(user => {
        if (user) {
            initBookshelf();
        } else {
            window.location.href = 'login.html';
        }
    });
});
// ==================== GIFT BOX FUNCTIONALITY ====================

let giftOpenCount = 0;
let lastGiftOpenDate = null;

// Load gift open history
function loadGiftHistory() {
    giftOpenCount = parseInt(localStorage.getItem('giftOpenCount')) || 0;
    lastGiftOpenDate = localStorage.getItem('lastGiftOpenDate');
}

// Initialize gift box on all pages
function initializeGiftBox() {
    if (document.querySelector('.easter-egg')) return;
    
    const giftBox = document.createElement('button');
    giftBox.className = 'easter-egg';
    giftBox.innerHTML = '🎁';
    giftBox.setAttribute('data-bs-toggle', 'tooltip');
    giftBox.setAttribute('data-bs-placement', 'left');
    giftBox.setAttribute('data-bs-title', 'Click for a surprise! 🎁');
    giftBox.onclick = handleGiftOpen;
    
    document.body.appendChild(giftBox);
    
    // Initialize Bootstrap tooltip
    if (typeof bootstrap !== 'undefined') {
        new bootstrap.Tooltip(giftBox);
    }
}

// Main gift box handler
function handleGiftOpen() {
    const today = new Date().toDateString();
    
    // Check if it's a new day
    if (lastGiftOpenDate !== today) {
        giftOpenCount++;
        lastGiftOpenDate = today;
        
        localStorage.setItem('giftOpenCount', giftOpenCount.toString());
        localStorage.setItem('lastGiftOpenDate', today);
    }
    
    // Random interactions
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
    
    // Check for achievement unlocks
    if (giftOpenCount === 5) {
        unlockSecretAchievement();
    }
    
    // Visual feedback
    const giftButton = document.querySelector('.easter-egg');
    giftButton.style.transform = 'scale(0.9)';
    setTimeout(() => {
        giftButton.style.transform = 'scale(1)';
    }, 150);
}

// Interaction functions (same as before)
function showFunFact() {
    const funFacts = [
        "Did you know? The average person reads 12 books per year!",
        "Reading 6 minutes a day can reduce stress by 68%! 📚",
        "The longest novel ever has 2.1 million words!",
        "You're building your very own mind palace with every book! 🏰",
        "Books are like passports to infinite worlds! ✈️"
    ];
    const randomFact = funFacts[Math.floor(Math.random() * funFacts.length)];
    showAlert(`🎉 Fun Fact: ${randomFact}`, 'info');
}

function showDailyQuote() {
    const quotes = [
        { quote: "The more that you read, the more things you will know. The more that you learn, the more places you'll go.", author: "Dr. Seuss" },
        { quote: "A reader lives a thousand lives before he dies. The man who never reads lives only one.", author: "George R.R. Martin" }
    ];
    const randomQuote = quotes[Math.floor(Math.random() * quotes.length)];
    showAlert(`📖 "${randomQuote.quote}" - ${randomQuote.author}`, 'success');
}

// ... include all the other interaction functions from previous code

// Enhanced alert function
function showAlert(message, type = 'info') {
    const existingAlert = document.querySelector('.custom-alert');
    if (existingAlert) existingAlert.remove();
    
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
            <div style="flex: 1;">${message}</div>
            <button type="button" class="btn-close" data-bs-dismiss="alert" style="margin-left: 10px;"></button>
        </div>
    `;
    
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
        if (alertDiv.parentNode) alertDiv.remove();
    }, 5000);
}

// Initialize when any page loads
document.addEventListener('DOMContentLoaded', function() {
    initializeGiftBox();
    loadGiftHistory();
});