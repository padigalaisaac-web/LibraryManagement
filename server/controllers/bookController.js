import Book from '../models/Book.js';
import Transaction from '../models/Transaction.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { buildSearchRegex } from '../utils/search.js';

function parseQuantity(value) {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') {
    return null;
  }
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    return null;
  }
  return parsed;
}

function normalizeRequiredString(value, label) {
  if (typeof value !== 'string' || !value.trim()) {
    return { error: `${label} is required` };
  }
  return { value: value.trim() };
}

export const getBooks = asyncHandler(async (req, res) => {
  const regex = buildSearchRegex(req.query.search);
  const filter = regex
    ? {
        $or: [
          { title: regex },
          { author: regex },
          { isbn: regex },
          { category: regex }
        ]
      }
    : {};
  const books = await Book.find(filter).sort({ createdAt: -1 });
  res.json(books);
});

export const getBook = asyncHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ message: 'Book not found' });
  res.json(book);
});

export const createBook = asyncHandler(async (req, res) => {
  const { title, author, category, isbn, quantity } = req.body || {};

  const qty = quantity === undefined || quantity === null ? 1 : parseQuantity(quantity);
  if (qty === null) {
    return res.status(400).json({ message: 'Quantity must be a non-negative whole number' });
  }

  const parsedTitle = normalizeRequiredString(title, 'Title');
  if (parsedTitle.error) return res.status(400).json({ message: parsedTitle.error });

  const parsedAuthor = normalizeRequiredString(author, 'Author');
  if (parsedAuthor.error) return res.status(400).json({ message: parsedAuthor.error });

  const parsedIsbn = normalizeRequiredString(isbn, 'ISBN');
  if (parsedIsbn.error) return res.status(400).json({ message: parsedIsbn.error });

  const parsedCategory =
    category === undefined || category === null || category === ''
      ? undefined
      : typeof category === 'string'
        ? category.trim() || undefined
        : null;
  if (parsedCategory === null) {
    return res.status(400).json({ message: 'Category must be a string' });
  }

  const book = await Book.create({
    title: parsedTitle.value,
    author: parsedAuthor.value,
    category: parsedCategory,
    isbn: parsedIsbn.value,
    quantity: qty,
    availableQuantity: qty
  });
  res.status(201).json(book);
});

export const updateBook = asyncHandler(async (req, res) => {
  const { title, author, category, isbn, quantity } = req.body || {};
  const fields = {};

  if (title !== undefined) {
    const parsedTitle = normalizeRequiredString(title, 'Title');
    if (parsedTitle.error) return res.status(400).json({ message: parsedTitle.error });
    fields.title = parsedTitle.value;
  }
  if (author !== undefined) {
    const parsedAuthor = normalizeRequiredString(author, 'Author');
    if (parsedAuthor.error) return res.status(400).json({ message: parsedAuthor.error });
    fields.author = parsedAuthor.value;
  }
  if (isbn !== undefined) {
    const parsedIsbn = normalizeRequiredString(isbn, 'ISBN');
    if (parsedIsbn.error) return res.status(400).json({ message: parsedIsbn.error });
    fields.isbn = parsedIsbn.value;
  }
  if (category !== undefined) {
    if (typeof category !== 'string') {
      return res.status(400).json({ message: 'Category must be a string' });
    }
    fields.category = category.trim() || 'General';
  }

  if (quantity !== undefined) {
    const newQty = parseQuantity(quantity);
    if (newQty === null) {
      return res.status(400).json({ message: 'Quantity must be a non-negative whole number' });
    }

    const literalFields = Object.fromEntries(
      Object.entries(fields).map(([key, value]) => [key, { $literal: value }])
    );

    const updated = await Book.findOneAndUpdate(
      {
        _id: req.params.id,
        $expr: { $gte: [newQty, { $subtract: ['$quantity', '$availableQuantity'] }] }
      },
      [
        {
          $set: {
            ...literalFields,
            availableQuantity: {
              $subtract: [newQty, { $subtract: ['$quantity', '$availableQuantity'] }]
            },
            quantity: newQty
          }
        }
      ],
      { new: true }
    );

    if (!updated) {
      const existing = await Book.findById(req.params.id);
      if (!existing) return res.status(404).json({ message: 'Book not found' });
      const issuedCount = existing.quantity - existing.availableQuantity;
      return res.status(400).json({
        message: `Quantity cannot be less than the ${issuedCount} copies currently issued`
      });
    }

    return res.json(updated);
  }

  const book = await Book.findByIdAndUpdate(
    req.params.id,
    { $set: fields },
    { new: true, runValidators: true }
  );
  if (!book) return res.status(404).json({ message: 'Book not found' });
  res.json(book);
});

export const deleteBook = asyncHandler(async (req, res) => {
  const book = await Book.findById(req.params.id);
  if (!book) return res.status(404).json({ message: 'Book not found' });

  const activeIssues = await Transaction.countDocuments({
    bookId: book._id,
    status: 'issued'
  });
  if (activeIssues > 0) {
    return res
      .status(400)
      .json({ message: 'Cannot delete a book that is currently issued' });
  }

  await book.deleteOne();
  res.json({ message: 'Book deleted' });
});
