import Transaction from '../models/Transaction.js';
import Book from '../models/Book.js';
import Member from '../models/Member.js';
import { asyncHandler } from '../middleware/errorHandler.js';

const VALID_STATUSES = new Set(['issued', 'returned']);

export const getTransactions = asyncHandler(async (req, res) => {
  const { status } = req.query;
  let filter = {};
  if (status !== undefined && status !== '') {
    if (typeof status !== 'string' || !VALID_STATUSES.has(status)) {
      return res.status(400).json({ message: 'Invalid status filter. Use "issued" or "returned".' });
    }
    filter = { status };
  }

  const transactions = await Transaction.find(filter)
    .populate('bookId', 'title author isbn')
    .populate('memberId', 'name email')
    .sort({ createdAt: -1 });
  res.json(transactions);
});

export const issueBook = asyncHandler(async (req, res) => {
  const { bookId, memberId } = req.body || {};
  if (typeof bookId !== 'string' || !bookId || typeof memberId !== 'string' || !memberId) {
    return res.status(400).json({ message: 'bookId and memberId are required' });
  }

  const memberExists = await Member.exists({ _id: memberId });
  if (!memberExists) return res.status(404).json({ message: 'Member not found' });

  const updatedBook = await Book.findOneAndUpdate(
    { _id: bookId, availableQuantity: { $gte: 1 } },
    { $inc: { availableQuantity: -1 } },
    { new: true }
  );

  if (!updatedBook) {
    const bookExists = await Book.exists({ _id: bookId });
    if (!bookExists) return res.status(404).json({ message: 'Book not found' });
    return res.status(400).json({ message: 'No copies available for this book' });
  }

  let transaction;
  try {
    transaction = await Transaction.create({ bookId, memberId });
  } catch (err) {
    await Book.findByIdAndUpdate(bookId, { $inc: { availableQuantity: 1 } }).catch((rollbackErr) => {
      console.error('Failed to roll back book availability:', rollbackErr);
    });
    throw err;
  }

  const populated = await transaction.populate([
    { path: 'bookId', select: 'title author isbn' },
    { path: 'memberId', select: 'name email' }
  ]);
  res.status(201).json(populated);
});

export const returnBook = asyncHandler(async (req, res) => {
  const transaction = await Transaction.findOneAndUpdate(
    { _id: req.params.id, status: 'issued' },
    { $set: { status: 'returned', returnDate: new Date() } },
    { new: true }
  );

  if (!transaction) {
    const exists = await Transaction.exists({ _id: req.params.id });
    if (!exists) return res.status(404).json({ message: 'Transaction not found' });
    return res.status(400).json({ message: 'Book already returned' });
  }

  try {
    await Book.findOneAndUpdate(
      { _id: transaction.bookId, $expr: { $lt: ['$availableQuantity', '$quantity'] } },
      { $inc: { availableQuantity: 1 } }
    );
  } catch (err) {
    await Transaction.findByIdAndUpdate(transaction._id, {
      $set: { status: 'issued', returnDate: null }
    }).catch((rollbackErr) => {
      console.error('Failed to roll back transaction return:', rollbackErr);
    });
    throw err;
  }

  const populated = await transaction.populate([
    { path: 'bookId', select: 'title author isbn' },
    { path: 'memberId', select: 'name email' }
  ]);
  res.json(populated);
});

export const getStats = asyncHandler(async (req, res) => {
  const [totalBooks, totalCopies, totalMembers, issuedBooks, returnedBooks] =
    await Promise.all([
      Book.countDocuments(),
      Book.aggregate([{ $group: { _id: null, total: { $sum: '$quantity' } } }]),
      Member.countDocuments(),
      Transaction.countDocuments({ status: 'issued' }),
      Transaction.countDocuments({ status: 'returned' })
    ]);

  res.json({
    totalBooks,
    totalCopies: totalCopies[0]?.total || 0,
    totalMembers,
    issuedBooks,
    returnedBooks
  });
});
