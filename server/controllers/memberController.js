import Member from '../models/Member.js';
import Transaction from '../models/Transaction.js';
import { asyncHandler } from '../middleware/errorHandler.js';
import { buildSearchRegex } from '../utils/search.js';

export const getMembers = asyncHandler(async (req, res) => {
  const regex = buildSearchRegex(req.query.search);
  const filter = regex
    ? {
        $or: [
          { name: regex },
          { email: regex },
          { phone: regex }
        ]
      }
    : {};
  const members = await Member.find(filter).sort({ createdAt: -1 });
  res.json(members);
});

export const getMember = asyncHandler(async (req, res) => {
  const member = await Member.findById(req.params.id);
  if (!member) return res.status(404).json({ message: 'Member not found' });
  res.json(member);
});

export const createMember = asyncHandler(async (req, res) => {
  const { name, email, phone, membershipDate } = req.body || {};
  const payload = { name, email, phone };
  if (membershipDate !== undefined) payload.membershipDate = membershipDate;

  const member = await Member.create(payload);
  res.status(201).json(member);
});

export const updateMember = asyncHandler(async (req, res) => {
  const { name, email, phone } = req.body || {};
  const updates = {};
  if (name !== undefined) {
    if (typeof name !== 'string') return res.status(400).json({ message: 'Name must be a string' });
    updates.name = name;
  }
  if (email !== undefined) {
    if (typeof email !== 'string') return res.status(400).json({ message: 'Email must be a string' });
    updates.email = email;
  }
  if (phone !== undefined) {
    if (typeof phone !== 'string') return res.status(400).json({ message: 'Phone must be a string' });
    updates.phone = phone;
  }

  const member = await Member.findByIdAndUpdate(
    req.params.id,
    { $set: updates },
    { new: true, runValidators: true }
  );
  if (!member) return res.status(404).json({ message: 'Member not found' });
  res.json(member);
});

export const deleteMember = asyncHandler(async (req, res) => {
  const member = await Member.findById(req.params.id);
  if (!member) return res.status(404).json({ message: 'Member not found' });

  const activeIssues = await Transaction.countDocuments({
    memberId: member._id,
    status: 'issued'
  });
  if (activeIssues > 0) {
    return res
      .status(400)
      .json({ message: 'Cannot delete a member with issued books' });
  }

  await member.deleteOne();
  res.json({ message: 'Member deleted' });
});
