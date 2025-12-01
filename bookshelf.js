// Enhanced Bookshelf Functionality with Google Books API Integration
class BookshelfManager {
    constructor() {
        this.books = [];
        this.filteredBooks = [];
        this.currentFilter = 'all';
        this.currentSearch = '';
        this.currentSort = 'recent';
        this.currentUser = null;
        this.currentEditingBook = null;
        
        this.init();
    }

    async init() {
        await this.checkAuth();
        this.setupEventListeners();
        this.loadBookshelf();
    }

    async checkAuth() {
        return new Promise((resolve) => {
            firebase.auth().onAuthStateChanged((user) => {
                if (user) {
                    this.currentUser = user;
                    console.log("User authenticated:", user.uid);
                    resolve(user);
                } else {
                    console.log("User not authenticated");
                    this.showLoginPrompt();
                    resolve(null);
                }
            });
        });
    }

    setupEventListeners() {
        // Filter buttons
        document.querySelectorAll('.btn-group .btn').forEach(btn => {
            btn.addEventListener('click', (e) => {
                document.querySelectorAll('.btn-group .btn').forEach(b => b.classList.remove('active'));
                e.target.classList.add('active');
                
                this.currentFilter = e.target.dataset.filter;
                this.applyFilters();
            });
        });

        // Search functionality
        const searchInput = document.getElementById('bookSearch');
        if (searchInput) {
            searchInput.addEventListener('input', (e) => {
                this.currentSearch = e.target.value.toLowerCase();
                this.applyFilters();
            });
        }

        // Sort dropdown
        const sortSelect = document.getElementById('bookSort');
        if (sortSelect) {
            sortSelect.addEventListener('change', (e) => {
                this.currentSort = e.target.value;
                this.applyFilters();
            });
        }
    }

    async loadBookshelf() {
        if (!this.currentUser) return;

        try {
            this.showLoadingState();

            // Load books based on current filter
            if (this.currentFilter === 'reading') {
                await this.loadReadingBooks();
            } else if (this.currentFilter === 'completed') {
                await this.loadCompletedBooks();
            } else {
                await this.loadAllBooks();
            }

            if (this.books.length === 0) {
                this.showEmptyState();
            } else {
                this.updateStatistics();
                this.applyFilters();
            }
        } catch (error) {
            console.error("Error loading books:", error);
            this.showErrorState();
        }
    }

    async loadAllBooks() {
        this.books = [];
        
        // Load from both collections and enrich with Google Books data
        const readingSnapshot = await db.collection('readinglist')
            .where('userId', '==', this.currentUser.uid)
            .get();

        for (const doc of readingSnapshot.docs) {
            const bookData = doc.data();
            bookData.id = doc.id;
            bookData.source = 'readinglist';
            bookData.status = 'reading';
            
            // Enrich with Google Books data
            await this.enrichBookWithGoogleData(bookData);
            
            // Calculate progress
            bookData.progress = this.calculateProgress(bookData.currentPage, bookData.pageCount);
            this.books.push(bookData);
        }

        const booksSnapshot = await db.collection('books')
            .where('userId', '==', this.currentUser.uid)
            .get();

        for (const doc of booksSnapshot.docs) {
            const bookData = doc.data();
            bookData.id = doc.id;
            bookData.source = 'books';
            bookData.status = bookData.status || 'to-read';
            
            // Enrich with Google Books data
            await this.enrichBookWithGoogleData(bookData);
            
            // Calculate progress
            bookData.progress = this.calculateProgress(bookData.currentPage, bookData.pageCount);
            this.books.push(bookData);
        }
    }

    async loadReadingBooks() {
        this.books = [];
        
        // Load reading list books (always reading)
        const readingSnapshot = await db.collection('readinglist')
            .where('userId', '==', this.currentUser.uid)
            .get();

        for (const doc of readingSnapshot.docs) {
            const bookData = doc.data();
            bookData.id = doc.id;
            bookData.source = 'readinglist';
            bookData.status = 'reading';
            
            await this.enrichBookWithGoogleData(bookData);
            bookData.progress = this.calculateProgress(bookData.currentPage, bookData.pageCount);
            this.books.push(bookData);
        }

        // Load books from books collection that are not completed
        const booksSnapshot = await db.collection('books')
            .where('userId', '==', this.currentUser.uid)
            .where('status', 'in', ['reading', 'to-read'])
            .get();

        for (const doc of booksSnapshot.docs) {
            const bookData = doc.data();
            bookData.id = doc.id;
            bookData.source = 'books';
            bookData.status = bookData.status || 'to-read';
            
            await this.enrichBookWithGoogleData(bookData);
            bookData.progress = this.calculateProgress(bookData.currentPage, bookData.pageCount);
            this.books.push(bookData);
        }
    }

    async loadCompletedBooks() {
        this.books = [];
        
        // Load only completed books from books collection
        const snapshot = await db.collection('books')
            .where('userId', '==', this.currentUser.uid)
            .where('status', '==', 'completed')
            .get();

        for (const doc of snapshot.docs) {
            const bookData = doc.data();
            bookData.id = doc.id;
            bookData.source = 'books';
            bookData.status = 'completed';
            
            await this.enrichBookWithGoogleData(bookData);
            bookData.progress = 100; // Completed books always have 100% progress
            this.books.push(bookData);
        }
    }

     async enrichBookWithGoogleData(bookData) {
    console.log("Enriching book data:", bookData);
    
    // Check if we already have complete Google Books data
    if (bookData.volumeInfo && bookData.volumeInfo.pageCount) {
        console.log("Already has volumeInfo with pageCount:", bookData.volumeInfo.pageCount);
        bookData.pageCount = bookData.volumeInfo.pageCount;
        bookData.title = bookData.title || bookData.volumeInfo.title;
        bookData.author = bookData.author || (bookData.volumeInfo.authors ? bookData.volumeInfo.authors[0] : 'Unknown Author');
        bookData.image = bookData.image || bookData.volumeInfo.imageLinks?.thumbnail;
        return bookData;
    }
    
    // If we have pageCount directly, use it
    if (bookData.pageCount) {
        console.log("Has direct pageCount:", bookData.pageCount);
        return bookData;
    }
    
    // Try to get Google Books ID from different possible fields
    let googleBooksId = bookData.googleBooksId || 
                       bookData.id?.replace('google:', '') || 
                       bookData.volumeId;
    
    console.log("Google Books ID found:", googleBooksId);
    
    if (googleBooksId) {
        try {
            console.log("Fetching from Google Books API...");
            const response = await fetch(`https://www.googleapis.com/books/v1/volumes/${googleBooksId}`);
            
            if (!response.ok) {
                throw new Error(`HTTP error! status: ${response.status}`);
            }
            
            const googleBookData = await response.json();
            console.log("Google Books API response:", googleBookData);
            
            if (googleBookData.volumeInfo) {
                // Store the complete volumeInfo for future use
                bookData.volumeInfo = googleBookData.volumeInfo;
                
                // Extract and set page count
                if (googleBookData.volumeInfo.pageCount) {
                    bookData.pageCount = googleBookData.volumeInfo.pageCount;
                    console.log("Set pageCount from Google Books:", bookData.pageCount);
                }
                
                // Ensure we have basic book information
                bookData.title = bookData.title || googleBookData.volumeInfo.title;
                bookData.author = bookData.author || (googleBookData.volumeInfo.authors ? googleBookData.volumeInfo.authors[0] : 'Unknown Author');
                bookData.image = bookData.image || googleBookData.volumeInfo.imageLinks?.thumbnail;
                
                // Update the book in Firestore with the enriched data
                try {
                    const updateData = {
                        volumeInfo: googleBookData.volumeInfo
                    };
                    
                    if (googleBookData.volumeInfo.pageCount) {
                        updateData.pageCount = googleBookData.volumeInfo.pageCount;
                    }
                    
                    if (!bookData.title && googleBookData.volumeInfo.title) {
                        updateData.title = googleBookData.volumeInfo.title;
                    }
                    
                    if (!bookData.author && googleBookData.volumeInfo.authors) {
                        updateData.author = googleBookData.volumeInfo.authors[0];
                    }
                    
                    if (!bookData.image && googleBookData.volumeInfo.imageLinks?.thumbnail) {
                        updateData.image = googleBookData.volumeInfo.imageLinks.thumbnail;
                    }
                    
                    console.log("Updating Firestore with:", updateData);
                    await db.collection(bookData.source).doc(bookData.id).update(updateData);
                    
                } catch (firestoreError) {
                    console.warn('Could not update Firestore:', firestoreError);
                }
            }
        } catch (error) {
            console.warn('Could not fetch data from Google Books:', error);
        }
    } else {
        console.log("No Google Books ID available for book:", bookData.title);
    }
    
    console.log("Final book data after enrichment:", bookData);
    return bookData;
}

    calculateProgress(currentPage, totalPages) {
        if (!currentPage || !totalPages || totalPages === 0) {
            return 0;
        }
        const progress = Math.min(Math.round((currentPage / totalPages) * 100), 100);
        return progress;
    }

    applyFilters() {
        // Apply search filter
        this.filteredBooks = this.books.filter(book => {
            const matchesSearch = !this.currentSearch || 
                book.title?.toLowerCase().includes(this.currentSearch) ||
                book.author?.toLowerCase().includes(this.currentSearch);

            const matchesFilter = this.currentFilter === 'all' || 
                                book.status === this.currentFilter;

            return matchesSearch && matchesFilter;
        });

        // Apply sorting
        this.sortBooks();
        
        // Render books
        this.renderBooks();
    }

    sortBooks() {
        switch(this.currentSort) {
            case 'title':
                this.filteredBooks.sort((a, b) => (a.title || '').localeCompare(b.title || ''));
                break;
            case 'author':
                this.filteredBooks.sort((a, b) => (a.author || '').localeCompare(b.author || ''));
                break;
            case 'rating':
                this.filteredBooks.sort((a, b) => (b.rating || 0) - (a.rating || 0));
                break;
            case 'progress':
                this.filteredBooks.sort((a, b) => (b.progress || 0) - (a.progress || 0));
                break;
            case 'recent':
            default:
                this.filteredBooks.sort((a, b) => new Date(b.addedDate || 0) - new Date(a.addedDate || 0));
                break;
        }
    }

    renderBooks() {
        const container = document.getElementById('booksContainer');
        
        if (this.filteredBooks.length === 0) {
            this.showEmptyState();
            return;
        }

        const booksHTML = this.filteredBooks.map(book => this.createBookCard(book)).join('');
        container.innerHTML = booksHTML;
        this.showBooks();
    }

    createBookCard(book) {
        const title = book.title || 'Untitled';
        const author = book.author || 'Unknown Author';
        const status = book.status || 'to-read';
        const rating = book.rating || 0;
        const currentPage = book.currentPage || 0;
        const pageCount = book.pageCount || 0;
        const progress = book.progress || 0;
        
        const statusBadge = this.getStatusBadge(status);
        const ratingStars = this.getRatingStars(rating);
        const statusClass = this.getStatusClass(status);

        return `
            <div class="col-sm-6 col-lg-4 col-xl-3 mb-4">
                <div class="book-card card h-100 ${statusClass}" data-book-id="${book.id}" data-source="${book.source}">
                    <div class="position-relative">
                        <img src="${book.image || book.volumeInfo?.imageLinks?.thumbnail || 'https://via.placeholder.com/150x200?text=No+Cover'}" 
                             class="card-img-top book-cover" 
                             alt="${title}"
                             onerror="this.src='https://via.placeholder.com/150x200?text=No+Cover'">
                        ${statusBadge}
                        ${progress > 0 ? `<span class="badge bg-info position-absolute top-0 start-0 m-2">${progress}%</span>` : ''}
                        ${book.source === 'readinglist' ? 
                          '<span class="badge bg-info position-absolute bottom-0 start-0 m-2">Reading List</span>' : 
                          '<span class="badge bg-secondary position-absolute bottom-0 start-0 m-2">My Books</span>'}
                    </div>
                    <div class="card-body d-flex flex-column">
                        <h6 class="card-title text-truncate">${title}</h6>
                        <p class="card-text text-muted small text-truncate">by ${author}</p>
                        
                        ${pageCount > 0 ? `
                        <div class="mt-auto">
                            <div class="d-flex justify-content-between small mb-1">
                                <span>Progress</span>
                                <span>${progress}%</span>
                            </div>
                            <div class="progress mb-2" style="height: 8px;">
                                <div class="progress-bar ${progress === 100 ? 'bg-success' : ''}" 
                                     style="width: ${progress}%"
                                     role="progressbar" 
                                     aria-valuenow="${progress}" 
                                     aria-valuemin="0" 
                                     aria-valuemax="100">
                                </div>
                            </div>
                            <p class="small text-muted mb-2">
                                Page ${currentPage} of ${pageCount}
                            </p>
                        </div>
                        ` : `
                        <div class="mt-auto">
                            <div class="d-flex justify-content-between small mb-1">
                                <span>Progress</span>
                                <span>${progress}%</span>
                            </div>
                            <div class="progress mb-2" style="height: 8px;">
                                <div class="progress-bar" style="width: ${progress}%"></div>
                            </div>
                            <p class="small text-muted mb-2">Page count not available</p>
                        </div>
                        `}
                        
                        ${rating > 0 ? `
                        <div class="d-flex align-items-center mt-2">
                            <div class="me-2">${ratingStars}</div>
                            <small class="text-muted">${rating}/5</small>
                        </div>
                        ` : ''}
                        
                        <div class="mt-auto pt-3">
                            <div class="btn-group w-100" role="group">
                                <button type="button" class="btn btn-outline-primary btn-sm" 
                                    onclick="bookshelfManager.updateProgress('${book.id}', '${book.source}')">
                                    <i class="bi bi-graph-up"></i> Progress
                                </button>
                                <button type="button" class="btn btn-outline-primary btn-sm" 
                                    onclick="bookshelfManager.rateBook('${book.id}', '${book.source}')">
                                    <i class="bi bi-star"></i> Rate
                                </button>
                                <div class="dropdown">
                                    <button class="btn btn-outline-primary btn-sm dropdown-toggle" 
                                            type="button" data-bs-toggle="dropdown">
                                        <i class="bi bi-three-dots"></i>
                                    </button>
                                    <ul class="dropdown-menu">
                                        <li><a class="dropdown-item" href="#" onclick="bookshelfManager.editBook('${book.id}', '${book.source}')">
                                            <i class="bi bi-pencil me-2"></i>Edit
                                        </a></li>
                                        <li><a class="dropdown-item" href="#" onclick="bookshelfManager.viewDetails('${book.id}')">
                                            <i class="bi bi-info-circle me-2"></i>Details
                                        </a></li>
                                        <li><hr class="dropdown-divider"></li>
                                        <li><a class="dropdown-item text-danger" href="#" onclick="bookshelfManager.removeBook('${book.id}', '${book.source}')">
                                            <i class="bi bi-trash me-2"></i>Remove
                                        </a></li>
                                    </ul>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        `;
    }

    getStatusBadge(status) {
        const badges = {
            'reading': '<span class="badge bg-warning position-absolute top-0 end-0 m-2">Reading</span>',
            'completed': '<span class="badge bg-success position-absolute top-0 end-0 m-2">Completed</span>',
            'to-read': '<span class="badge bg-primary position-absolute top-0 end-0 m-2">To Read</span>'
        };
        return badges[status] || '';
    }

    getStatusClass(status) {
        const classes = {
            'reading': 'reading',
            'completed': 'completed', 
            'to-read': 'to-read'
        };
        return classes[status] || '';
    }

    getRatingStars(rating) {
        if (!rating) return '<span class="text-muted small">Not rated</span>';
        
        let stars = '';
        const fullStars = Math.floor(rating);
        const hasHalfStar = rating % 1 >= 0.5;
        
        for (let i = 0; i < fullStars; i++) {
            stars += '<i class="bi bi-star-fill text-warning"></i>';
        }
        if (hasHalfStar) {
            stars += '<i class="bi bi-star-half text-warning"></i>';
        }
        const emptyStars = 5 - fullStars - (hasHalfStar ? 1 : 0);
        for (let i = 0; i < emptyStars; i++) {
            stars += '<i class="bi bi-star text-warning"></i>';
        }
        
        return stars;
    }

    updateStatistics() {
        const totalBooks = this.books.length;
        const readingNow = this.books.filter(book => book.status === 'reading').length;
        const completed = this.books.filter(book => book.status === 'completed').length;
        
        const ratedBooks = this.books.filter(book => book.rating > 0);
        const avgRating = ratedBooks.length > 0 ? 
            (ratedBooks.reduce((sum, book) => sum + book.rating, 0) / ratedBooks.length).toFixed(1) : '0.0';

        document.getElementById('totalBooks').textContent = totalBooks;
        document.getElementById('readingNow').textContent = readingNow;
        document.getElementById('completed').textContent = completed;
        document.getElementById('avgRating').textContent = avgRating;

        this.animateCounters();
    }

    animateCounters() {
        const counters = document.querySelectorAll('.stat-number');
        counters.forEach(counter => {
            const target = parseInt(counter.textContent);
            let current = 0;
            const increment = target / 50;
            const timer = setInterval(() => {
                current += increment;
                if (current >= target) {
                    counter.textContent = target;
                    clearInterval(timer);
                } else {
                    counter.textContent = Math.floor(current);
                }
            }, 20);
        });
    }

    async updateProgress(bookId, source) {
        const book = this.books.find(b => b.id === bookId && b.source === source);
        if (!book) return;

        // Store current book for reference
        this.currentEditingBook = book;
        
        // Create and show professional progress modal
        this.createProgressModal(book);
    }

    createProgressModal(book) {
        console.log("Book data for progress modal:", book);
        
        // Get page count from multiple possible sources
        const totalPages = book.pageCount || book.volumeInfo?.pageCount || 0;
        const currentPage = book.currentPage || 0;
        const progress = book.progress || 0;
        
        console.log("Total pages found:", totalPages);
        console.log("Page count sources:", {
            pageCount: book.pageCount,
            volumeInfo: book.volumeInfo?.pageCount
        });

        const modalHTML = `
            <div class="modal fade" id="progressModal" tabindex="-1" aria-labelledby="progressModalLabel" aria-hidden="true">
                <div class="modal-dialog modal-lg">
                    <div class="modal-content">
                        <div class="modal-header">
                            <h5 class="modal-title" id="progressModalLabel">
                                <i class="bi bi-bookmark-check me-2"></i>
                                Update Reading Progress
                            </h5>
                            <button type="button" class="btn-close" data-bs-dismiss="modal" aria-label="Close"></button>
                        </div>
                        <div class="modal-body">
                            <div class="row">
                                <div class="col-md-4 text-center">
                                    <img src="${book.image || book.volumeInfo?.imageLinks?.thumbnail || 'https://via.placeholder.com/150x200?text=No+Cover'}" 
                                         class="img-fluid rounded mb-3" 
                                         alt="${book.title}"
                                         style="max-height: 200px;">
                                    <h6 class="fw-bold">${book.title}</h6>
                                    <p class="text-muted small">by ${book.author || 'Unknown Author'}</p>
                                    ${totalPages > 0 ? `<p class="text-muted small"><i class="bi bi-file-text me-1"></i>${totalPages} pages total</p>` : ''}
                                </div>
                                <div class="col-md-8">
                                    ${totalPages > 0 ? `
                                    <div class="mb-4">
                                        <div class="d-flex justify-content-between align-items-center mb-2">
                                            <label class="form-label fw-bold">Current Page</label>
                                            <span class="text-muted small">Total: ${totalPages} pages</span>
                                        </div>
                                        <input type="number" 
                                               class="form-control form-control-lg" 
                                               id="currentPageInput" 
                                               min="0" 
                                               max="${totalPages}" 
                                               value="${currentPage}"
                                               style="font-size: 1.1rem;">
                                        <div class="d-flex justify-content-between mt-1">
                                            <small class="text-muted">Start: 0</small>
                                            <small class="text-muted">End: ${totalPages}</small>
                                        </div>
                                    </div>
                                    
                                    <div class="mb-4">
                                        <label class="form-label fw-bold mb-3">Reading Progress</label>
                                        <div class="progress mb-2" style="height: 20px;">
                                            <div class="progress-bar bg-success" 
                                                 id="progressBar" 
                                                 style="width: ${progress}%"
                                                 role="progressbar" 
                                                 aria-valuenow="${progress}" 
                                                 aria-valuemin="0" 
                                                 aria-valuemax="100">
                                                <span class="progress-text">${progress}%</span>
                                            </div>
                                        </div>
                                        <div class="text-center">
                                            <small class="text-muted" id="progressText">
                                                Page ${currentPage} of ${totalPages} • ${progress}% Complete
                                            </small>
                                        </div>
                                    </div>
                                    
                                    <div class="row text-center mb-3">
                                        <div class="col-4">
                                            <button type="button" class="btn btn-outline-primary btn-sm w-100 quick-progress-btn" data-percentage="25">
                                                25%
                                            </button>
                                        </div>
                                        <div class="col-4">
                                            <button type="button" class="btn btn-outline-primary btn-sm w-100 quick-progress-btn" data-percentage="50">
                                                50%
                                            </button>
                                        </div>
                                        <div class="col-4">
                                            <button type="button" class="btn btn-outline-primary btn-sm w-100 quick-progress-btn" data-percentage="75">
                                                75%
                                            </button>
                                        </div>
                                    </div>
                                    ` : `
                                    <div class="alert alert-warning">
                                        <div class="d-flex align-items-center">
                                            <i class="bi bi-exclamation-triangle me-2 fs-4"></i>
                                            <div>
                                                <strong>Page count not available</strong>
                                                <p class="mb-0 small">Please enter your current page manually. Total pages will be estimated when you mark as completed.</p>
                                            </div>
                                        </div>
                                    </div>
                                    <div class="mb-4">
                                        <label class="form-label fw-bold">Current Page</label>
                                        <input type="number" 
                                               class="form-control form-control-lg" 
                                               id="currentPageInput" 
                                               min="0" 
                                               value="${currentPage}"
                                               style="font-size: 1.1rem;">
                                        <small class="text-muted">Enter the page number you're currently reading</small>
                                    </div>
                                    
                                    <div class="mb-4">
                                        <label class="form-label fw-bold mb-3">Reading Progress</label>
                                        <div class="progress mb-2" style="height: 20px;">
                                            <div class="progress-bar bg-warning" 
                                                 id="progressBar" 
                                                 style="width: 0%"
                                                 role="progressbar" 
                                                 aria-valuenow="0" 
                                                 aria-valuemin="0" 
                                                 aria-valuemax="100">
                                                <span class="progress-text">Manual Entry</span>
                                            </div>
                                        </div>
                                        <div class="text-center">
                                            <small class="text-muted" id="progressText">
                                                Page ${currentPage} • Progress not calculated
                                            </small>
                                        </div>
                                    </div>
                                    `}
                                    
                                    <div class="form-check mb-3">
                                        <input class="form-check-input" type="checkbox" id="markAsCompleted" ${book.status === 'completed' ? 'checked' : ''}>
                                        <label class="form-check-label" for="markAsCompleted">
                                            <i class="bi bi-check-circle me-1"></i>
                                            Mark as completed
                                        </label>
                                    </div>
                                    
                                    ${totalPages === 0 ? `
                                    <div class="alert alert-info">
                                        <div class="d-flex align-items-center">
                                            <i class="bi bi-info-circle me-2"></i>
                                            <div>
                                                <strong>Missing page count?</strong>
                                                <p class="mb-0 small">The system will estimate total pages when you mark this book as completed.</p>
                                            </div>
                                        </div>
                                    </div>
                                    ` : ''}
                                </div>
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button type="button" class="btn btn-outline-secondary" data-bs-dismiss="modal">Cancel</button>
                            <button type="button" class="btn btn-primary" id="saveProgressBtn">
                                <i class="bi bi-check-lg me-1"></i>
                                Save Progress
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        `;
        
        // Remove existing modal if any
        const existingModal = document.getElementById('progressModal');
        if (existingModal) {
            existingModal.remove();
        }
        
        // Add modal to body
        document.body.insertAdjacentHTML('beforeend', modalHTML);
        
        // Initialize event listeners after modal is added to DOM
        this.initializeProgressModalListeners(book);
        
        // Show modal
        const progressModal = new bootstrap.Modal(document.getElementById('progressModal'));
        progressModal.show();
    }

    initializeProgressModalListeners(book) {
        // Page input listener
        const pageInput = document.getElementById('currentPageInput');
        if (pageInput) {
            pageInput.addEventListener('input', () => {
                this.updateProgressDisplay(book);
            });
            
            pageInput.addEventListener('change', () => {
                this.updateProgressDisplay(book);
            });
        }
        
        // Quick progress buttons
        const quickButtons = document.querySelectorAll('.quick-progress-btn');
        quickButtons.forEach(button => {
            button.addEventListener('click', (e) => {
                const percentage = parseInt(e.target.dataset.percentage);
                this.setProgressPercentage(percentage, book);
            });
        });
        
        // Save progress button
        const saveBtn = document.getElementById('saveProgressBtn');
        if (saveBtn) {
            saveBtn.addEventListener('click', () => {
                this.saveProgress(book.id, book.source);
            });
        }
        
        // Mark as completed checkbox auto-update
        const markCompleted = document.getElementById('markAsCompleted');
        if (markCompleted) {
            markCompleted.addEventListener('change', () => {
                this.handleCompletionCheckbox(book);
            });
        }
        
        // Initial display update
        this.updateProgressDisplay(book);
    }

    updateProgressDisplay(book) {
        const totalPages = book.pageCount || book.volumeInfo?.pageCount || 0;
        const pageInput = document.getElementById('currentPageInput');
        const progressBar = document.getElementById('progressBar');
        const progressText = document.getElementById('progressText');
        const markAsCompleted = document.getElementById('markAsCompleted');
        
        if (!pageInput) return;
        
        let currentPage = parseInt(pageInput.value) || 0;
        
        // Validate page input
        if (totalPages > 0 && currentPage > totalPages) {
            currentPage = totalPages;
            pageInput.value = totalPages;
        }
        
        // Calculate progress
        let progress = 0;
        if (totalPages > 0) {
            progress = Math.min(Math.round((currentPage / totalPages) * 100), 100);
        }
        
        // Update progress bar if it exists
        if (progressBar) {
            if (totalPages > 0) {
                progressBar.style.width = `${progress}%`;
                progressBar.setAttribute('aria-valuenow', progress);
                progressBar.className = 'progress-bar bg-success';
                
                // Update progress text inside bar
                const progressTextElement = progressBar.querySelector('.progress-text');
                if (progressTextElement) {
                    progressTextElement.textContent = `${progress}%`;
                }
            } else {
                // No total pages available
                progressBar.style.width = `100%`;
                progressBar.className = 'progress-bar bg-warning';
                const progressTextElement = progressBar.querySelector('.progress-text');
                if (progressTextElement) {
                    progressTextElement.textContent = 'Manual Entry';
                }
            }
        }
        
        // Update info text if it exists
        if (progressText) {
            if (totalPages > 0) {
                progressText.textContent = `Page ${currentPage} of ${totalPages} • ${progress}% Complete`;
            } else {
                progressText.textContent = `Current Page: ${currentPage} • Progress not calculated`;
            }
        }
        
        // Auto-check completed if at 100% or if manually checked
        if (markAsCompleted) {
            if (totalPages > 0 && progress === 100) {
                markAsCompleted.checked = true;
            } else if (currentPage > 0 && totalPages === 0) {
                // For books without page count, let user manually mark as completed
                // Don't auto-check in this case
            }
        }
    }

    setProgressPercentage(percentage, book) {
        const totalPages = book.pageCount || book.volumeInfo?.pageCount || 0;
        if (totalPages > 0) {
            const targetPage = Math.round((percentage / 100) * totalPages);
            const pageInput = document.getElementById('currentPageInput');
            if (pageInput) {
                pageInput.value = targetPage;
                this.updateProgressDisplay(book);
            }
        }
    }

    handleCompletionCheckbox(book) {
        const markAsCompleted = document.getElementById('markAsCompleted');
        const pageInput = document.getElementById('currentPageInput');
        const totalPages = book.pageCount || book.volumeInfo?.pageCount || 0;
        
        if (markAsCompleted && markAsCompleted.checked && totalPages > 0) {
            // If marking as completed, set to final page
            pageInput.value = totalPages;
            this.updateProgressDisplay(book);
        }
    }

    async saveProgress(bookId, source) {
        const book = this.books.find(b => b.id === bookId && b.source === source);
        if (!book) return;

        const pageInput = document.getElementById('currentPageInput');
        const markAsCompleted = document.getElementById('markAsCompleted');
        
        if (!pageInput) return;
        
        const currentPage = parseInt(pageInput.value) || 0;
        let totalPages = book.pageCount || book.volumeInfo?.pageCount || 0;
        let progress = 0;
        
        // Handle books without page count
        if (totalPages > 0) {
            progress = Math.min(Math.round((currentPage / totalPages) * 100), 100);
        } else if (markAsCompleted && markAsCompleted.checked && currentPage > 0) {
            // If marking as completed and no page count, use current page as total
            totalPages = currentPage;
            progress = 100;
        } else if (currentPage > 0) {
            // For ongoing reading without page count, set progress to 0 (unknown)
            progress = 0;
        }
        
        // Determine new status
        let newStatus = book.status;
        if (markAsCompleted && markAsCompleted.checked) {
            newStatus = 'completed';
        } else if (currentPage > 0) {
            newStatus = 'reading';
        }
        
        try {
            const updateData = {
                currentPage: currentPage,
                progress: progress,
                status: newStatus,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            };
            
            // If we determined total pages, update it
            if (totalPages > 0 && !book.pageCount) {
                updateData.pageCount = totalPages;
            }
            
            // Handle completion and moving between collections
            if (newStatus === 'completed' && source === 'readinglist') {
                await this.moveBookToCompleted(book, currentPage, progress);
                this.showToast('Book completed! Moved to completed books.', 'success');
            } else {
                await db.collection(source).doc(bookId).update(updateData);
                
                if (newStatus === 'completed') {
                    this.showToast('Book completed!', 'success');
                } else {
                    this.showToast('Progress updated successfully!', 'success');
                }
            }
            
            // Close modal
            const modalElement = document.getElementById('progressModal');
            if (modalElement) {
                const modal = bootstrap.Modal.getInstance(modalElement);
                if (modal) {
                    modal.hide();
                }
            }
            
            // Reload bookshelf
            this.loadBookshelf();
            
        } catch (error) {
            console.error('Error updating progress:', error);
            this.showToast('Error updating progress', 'error');
        }
    }

    async moveBookToCompleted(book, currentPage, progress) {
        // Copy book from readinglist to books collection
        const completedBookData = {
            ...book,
            currentPage: currentPage,
            progress: progress,
            status: 'completed',
            source: 'books',
            completedDate: firebase.firestore.FieldValue.serverTimestamp(),
            lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
        };
        
        // Remove the source field to avoid confusion
        delete completedBookData.source;
        
        // Add to books collection
        await db.collection('books').add(completedBookData);
        
        // Remove from readinglist
        await db.collection('readinglist').doc(book.id).delete();
    }

    async rateBook(bookId, source) {
        const book = this.books.find(b => b.id === bookId && b.source === source);
        if (!book) return;

        const rating = prompt(`Rate "${book.title}" from 1 to 5:`, book.rating || 0);
        if (rating === null) return;

        const ratingNum = parseFloat(rating);
        if (isNaN(ratingNum) || ratingNum < 0 || ratingNum > 5) {
            alert('Please enter a valid rating between 0 and 5');
            return;
        }

        try {
            await db.collection(source).doc(bookId).update({
                rating: ratingNum,
                lastUpdated: firebase.firestore.FieldValue.serverTimestamp()
            });

            this.showToast('Rating submitted!', 'success');
            this.loadBookshelf();
        } catch (error) {
            console.error('Error updating rating:', error);
            this.showToast('Error submitting rating', 'error');
        }
    }

    async removeBook(bookId, source) {
        const book = this.books.find(b => b.id === bookId && b.source === source);
        if (!book) return;

        if (confirm(`Are you sure you want to remove "${book.title}" from your ${source === 'readinglist' ? 'reading list' : 'books'}?`)) {
            try {
                await db.collection(source).doc(bookId).delete();
                this.showToast(`Book removed from your ${source === 'readinglist' ? 'reading list' : 'books'}`, 'success');
                this.loadBookshelf();
            } catch (error) {
                console.error('Error removing book:', error);
                this.showToast('Error removing book', 'error');
            }
        }
    }

    editBook(bookId, source) {
        this.showToast('Edit feature coming soon!', 'info');
    }

    viewDetails(bookId) {
        this.showToast('Book details feature coming soon!', 'info');
    }

    showLoadingState() {
        const container = document.getElementById('booksContainer');
        container.innerHTML = `
            <div class="col-12 text-center py-5">
                <div class="spinner-border text-primary pulse" role="status" style="width: 3rem; height: 3rem;">
                    <span class="visually-hidden">Loading...</span>
                </div>
                <p class="mt-3 text-muted">Curating your literary treasures...</p>
            </div>
        `;
    }

    showEmptyState() {
        const container = document.getElementById('booksContainer');
        let message = '';
        
        if (this.currentFilter === 'reading') {
            message = `
                <div class="col-12 text-center py-5">
                    <i class="bi bi-book fs-1 text-muted mb-3"></i>
                    <h5>No books in progress</h5>
                    <p class="text-muted mb-4">Start reading a book to see it here</p>
                    <button class="btn btn-primary" onclick="window.location.href='readinglist.html'">
                        <i class="bi bi-plus-circle me-2"></i>Add Books to Read
                    </button>
                </div>
            `;
        } else if (this.currentFilter === 'completed') {
            message = `
                <div class="col-12 text-center py-5">
                    <i class="bi bi-check-circle fs-1 text-muted mb-3"></i>
                    <h5>No completed books yet</h5>
                    <p class="text-muted mb-4">Finish reading a book to see it here</p>
                    <button class="btn btn-primary" onclick="window.location.href='books.html'">
                        <i class="bi bi-plus-circle me-2"></i>View My Books
                    </button>
                </div>
            `;
        } else {
            message = `
                <div class="col-12 text-center py-5">
                    <i class="bi bi-bookshelf fs-1 text-muted mb-3"></i>
                    <h5>Your bookshelf is waiting for stories</h5>
                    <p class="text-muted mb-4">Start building your collection by adding your first book</p>
                    <button class="btn btn-primary" onclick="window.location.href='search.html'">
                        <i class="bi bi-plus-circle me-2"></i>Add Your First Book
                    </button>
                </div>
            `;
        }
        
        container.innerHTML = message;
    }

    showErrorState() {
        const container = document.getElementById('booksContainer');
        container.innerHTML = `
            <div class="col-12 text-center py-5">
                <i class="bi bi-exclamation-triangle fs-1 text-warning mb-3"></i>
                <h5>Unable to load your bookshelf</h5>
                <p class="text-muted mb-3">Please check your connection and try again</p>
                <button class="btn btn-primary" onclick="bookshelfManager.loadBookshelf()">
                    <i class="bi bi-arrow-clockwise me-2"></i>Try Again
                </button>
            </div>
        `;
    }

    showBooks() {
        // Container already has content from renderBooks()
    }

    showLoginPrompt() {
        const container = document.getElementById('booksContainer');
        container.innerHTML = `
            <div class="col-12 text-center py-5">
                <i class="bi bi-person fs-1 text-muted mb-3"></i>
                <h5>Please log in to view your bookshelf</h5>
                <p class="text-muted mb-4">Sign in to access your personal book collection</p>
                <button class="btn btn-primary" onclick="window.location.href='login.html'">
                    <i class="bi bi-box-arrow-in-right me-2"></i>Sign In
                </button>
            </div>
        `;
    }

    showToast(message, type = 'info') {
        // Create toast container if it doesn't exist
        let toastContainer = document.getElementById('toastContainer');
        if (!toastContainer) {
            toastContainer = document.createElement('div');
            toastContainer.id = 'toastContainer';
            toastContainer.className = 'custom-toast';
            document.body.appendChild(toastContainer);
        }
        
        const toastId = 'toast-' + Date.now();
        const toast = document.createElement('div');
        toast.id = toastId;
        toast.className = `alert alert-${type} alert-dismissible fade show`;
        toast.innerHTML = `
            <div class="d-flex align-items-center">
                <i class="bi bi-${this.getToastIcon(type)} me-2"></i>
                <span>${message}</span>
                <button type="button" class="btn-close ms-2" data-bs-dismiss="alert"></button>
            </div>
        `;
        
        toastContainer.appendChild(toast);
        
        // Auto remove after 3 seconds
        setTimeout(() => {
            const toastElement = document.getElementById(toastId);
            if (toastElement) {
                toastElement.remove();
            }
        }, 3000);
    }

    getToastIcon(type) {
        const icons = {
            'success': 'check-circle',
            'error': 'exclamation-triangle',
            'warning': 'exclamation-triangle',
            'info': 'info-circle'
        };
        return icons[type] || 'info-circle';
    }
}

// Initialize the bookshelf manager when the page loads
let bookshelfManager;

document.addEventListener('DOMContentLoaded', function() {
    bookshelfManager = new BookshelfManager();
});