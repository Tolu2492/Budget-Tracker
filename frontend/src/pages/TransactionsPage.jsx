import React, {useEffect, useMemo, useState} from 'react';
import {api} from '../lib/api.js';
const DEFAULT_MONTH = '2026-01';

//format number as money string
function money(n) {
  const val = Number(n || 0);
  const abs = Math.abs(val).toFixed(2);
  if (val < 0) {
    return `-$${abs}`;
  }
  return `$${abs}`;

}

//Transactions management page
export default function TransactionsPage() {
  const [month, setMonth] = useState(DEFAULT_MONTH);
  const [data, setData] = useState({total: 0, items: [], limit: 25, offset: 0});
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);
  //new transaction form state
  const [date, setDate] = useState('2026-01-10');
  const [name, setName] = useState('Walmart');
  const [category, setCategory] = useState('Shopping');
  const [amount, setAmount] = useState(25.5);

  //month total spent (not page dependent)
  const [totalMonthSpent, setTotalMonthSpent] = useState(0);

  //load transactions for month with pagination
  async function load(offset = 0) {
    setLoading(true);
    setErr(null);
    try {
      const res = await api.listTransactions({month, limit: 25, offset});
      setData(res);
      return res;
    } 
    catch (e) {
      setErr(e.message);
      return null;
    } 
    finally {
      setLoading(false);
    }
  }

  //load total spent for the month (spend-only, credits excluded by backend analytics)
  async function loadTotalMonthSpent() {
    try {
      const rows = await api.categorySpending(month);
      let sum = 0;
      for (let i = 0; i < rows.length; i++) {
        const row = rows[i];
        sum += Number(row.total || 0);
      }
      setTotalMonthSpent(sum);
    } 
    catch {
      setTotalMonthSpent(0);
    }
  }

  useEffect(() => {
    load(0);
    loadTotalMonthSpent();
  }, [month]);

  //add new transaction
  async function addTx(e) {
    e.preventDefault();
    setErr(null);
    try {
      await api.createTransaction({
        date,
        name,
        category,
        amount: Number(amount),
      });
      await load(0);
      await loadTotalMonthSpent();
    } 
    catch (e) {
      setErr(e.message);
    }
  }

  //delete transaction
  async function del(id) {
    setErr(null);
    try {
      await api.deleteTransaction(id);

      const res = await load(data.offset);

      //if we deleted the last row on a non-first page, move back one page
      if (res && res.items && res.items.length === 0) {
        if (res.total > 0) {
          if (data.offset > 0) {
            const prevOffset = Math.max(0, data.offset - data.limit);
            await load(prevOffset);
          }
        }
      }

      await loadTotalMonthSpent();
    } 
    catch (e) {
      setErr(e.message);
    }
  }

  //import mock transactions
  async function importMock() {
    setErr(null);
    try {
      await api.importMock();
      await load(0);
      await loadTotalMonthSpent();
    } 
    catch (e) {
      setErr(e.message);
    }
  }

  //determine pages buttons
  let canPrev = false;
  if (data.offset > 0) {
    canPrev = true;
  }
  //is next page avail?
  let canNext = false;
  if (data.offset + data.limit < data.total) {
    canNext = true;
  }

  //page number calculation for display
  let currentPage = 1;
  if (data.limit > 0) {
    currentPage = Math.floor(data.offset / data.limit) + 1;
  }

  let totalPages = 1;
  if (data.limit > 0) {
    totalPages = Math.ceil(data.total / data.limit);
  }

  let rangeStart = 0;
  let rangeEnd = 0;
  if (data.total > 0) {
    rangeStart = data.offset + 1;
    rangeEnd = data.offset + data.items.length;
  }

  //display error if any
  let errorEl = null;
  if (err) {
    errorEl = (
      <div className="card" style={{borderColor: '#5c2c33', background: '#2a1416'}}>
        {err}
      </div>
    );
  }

  //transactions list content
  let listContentEl = null;
  if (loading) {
    listContentEl = <small className="muted">Loading…</small>;
  } 
  else if (data.items.length === 0) {
    //determine empty state message
    let message = `No transactions yet for ${month}. Use mock import, Plaid sync, or manual entry.`;

    if (data.total > 0) {
      message = 'No transactions on this page.';
    }
    listContentEl = (
      <small className="muted">
        {message}
      </small>
    );
  }

  else {
    //build table rows
    const rows = data.items.map((t) => {
      const amt = Number(t.amount || 0);
      const isCredit = amt < 0;
      //determine type label
      let typeLabel = 'Spent';
      if (isCredit) {
        typeLabel = 'Credit/Refund';
      }
      return (
        <tr key={t.id}>
          <td>{t.date}</td>
          <td>{t.name}</td>
          <td><span className="pill">{t.category}</span></td>
          <td>{money(amt)}</td>
          <td><span className="pill">{typeLabel}</span></td>
          <td><span className="pill">{t.source}</span></td>
          <td>
            <button className="danger" onClick={() => del(t.id)}>
              Delete
            </button>
          </td>
        </tr>
      );
    });
    //full list content
    listContentEl = (
      <>
        <table className="table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Name</th>
              <th>Category</th>
              <th>Amount</th>
              <th>Type</th>
              <th>Source</th>
              <th></th>
            </tr>
          </thead>
          <tbody>{rows}</tbody>
        </table>

        <div style={{display: 'flex', gap: 10, marginTop: 10}}>
          <button
            className="primary"
            disabled={!canPrev}
            onClick={() => {
              const nextOffset = Math.max(0, data.offset - data.limit);
              load(nextOffset);
            }}
          >
            Prev
          </button>

          <button
            className="primary"
            disabled={!canNext}
            onClick={() => {
              load(data.offset + data.limit);
            }}
          >
            Next
          </button>
            <small className="muted" style={{alignSelf: 'center'}}>
              Page {currentPage} of {totalPages} · Showing {rangeStart}–{rangeEnd} of {data.total}
            </small>
        </div>
      </>
    );
  }

  return (
    <div style={{display: 'grid', gap: 12}}>
      <div className="card">
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'}}>
          <div>
            <div style={{fontSize: 18, fontWeight: 800}}>Transactions</div>
          </div>

          <div style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
            <input
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              placeholder="YYYY-MM"
              style={{width: 120}}
            />

            <button className="primary" onClick={() => load(0)}>
              Refresh
            </button>

            <button className="primary" onClick={importMock}>
              Import sample transactions
            </button>

            <span className="pill">
              Total Spent This Month: ${totalMonthSpent.toFixed(2)}
            </span>
          </div>
        </div>
      </div>
      {errorEl}

      <div className="grid2">
        <div className="card">
          <div style={{fontWeight: 800}}>Add transaction</div>

          <form onSubmit={addTx} style={{marginTop: 10, display: 'grid', gap: 10}}>
            <input value={date} onChange={(e) => setDate(e.target.value)} placeholder="YYYY-MM-DD" />
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" />
            <input value={category} onChange={(e) => setCategory(e.target.value)} placeholder="Category" />
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount (negative = credit/refund)"
              type="number"
              step="0.01"
            />
            <button className="primary">Add</button>
          </form>

          <small className="muted" style={{display: 'block', marginTop: 10}}>
            Note: budgets/analytics track spent only (amount &gt; 0).
            Credits/refunds remain visible but don’t reduce spent.
          </small>
        </div>

        <div className="card">
          <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'baseline'}}>
            <div style={{fontWeight: 800}}>List ({month})</div>
            <small className="muted">{data.total} total</small>
          </div>

          <div style={{marginTop: 10}}>
            {listContentEl}
          </div>
        </div>
      </div>
    </div>
  );
}