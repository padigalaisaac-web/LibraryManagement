import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { bookService, memberService, transactionService } from '../services/api.js';
import Message from '../components/Message.jsx';
import Loader from '../components/Loader.jsx';

export default function IssueBook() {
  const navigate = useNavigate();
  const [books, setBooks] = useState([]);
  const [members, setMembers] = useState([]);
  const [bookId, setBookId] = useState('');
  const [memberId, setMemberId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setLoadFailed(false);
    Promise.all([bookService.list(), memberService.list()])
      .then(([b, m]) => {
        if (cancelled) return;
        setBooks(b);
        setMembers(m);
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadFailed(true);
        setError(err.message);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e) {
    e.preventDefault();
    if (loading || loadFailed) return;
    if (!bookId || !memberId) {
      setError('Please select both a book and a member');
      return;
    }
    setError('');
    setSaving(true);
    try {
      await transactionService.issue({ bookId, memberId });
      navigate('/transactions');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h2>Issue Book</h2>
      <Message type="error" text={error} />
      <Loader show={loading} />
      <form className="form" onSubmit={handleSubmit}>
        <fieldset className="fields" disabled={loading || loadFailed || saving}>
          <label>
            Book
            <select value={bookId} onChange={(e) => setBookId(e.target.value)}>
              <option value="">Select a book</option>
              {books.map((book) => (
                <option key={book._id} value={book._id} disabled={book.availableQuantity < 1}>
                  {book.title} ({book.availableQuantity} available)
                </option>
              ))}
            </select>
          </label>
          <label>
            Member
            <select value={memberId} onChange={(e) => setMemberId(e.target.value)}>
              <option value="">Select a member</option>
              {members.map((member) => (
                <option key={member._id} value={member._id}>
                  {member.name} ({member.email})
                </option>
              ))}
            </select>
          </label>
        </fieldset>
        <div className="actions">
          <button
            className="btn primary"
            type="submit"
            disabled={saving || loading || loadFailed}
          >
            {saving ? 'Issuing...' : 'Issue Book'}
          </button>
        </div>
      </form>
    </section>
  );
}
