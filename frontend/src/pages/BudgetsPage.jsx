import React, {useEffect, useMemo, useState} from 'react';
import {api} from '../lib/api.js';
const DEFAULT_MONTH = '2026-01';
//Budgets management page
export default function BudgetsPage() {
  const [month, setMonth] = useState(DEFAULT_MONTH);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState(null);

  const [category, setCategory] = useState('Groceries');
  const [amount, setAmount] = useState(300);
  //load budgets for month
  async function load() {
    setLoading(true);
    setErr(null);
    try {
      //fetch budgets
      const data = await api.listBudgets(month);
      setItems(data);
    } 
    catch (e) {
      setErr(e.message);
    } 
    finally {
      setLoading(false);
    }
  }
  useEffect(() => {load();}, [month]);
  //add new budget
  async function addBudget(e) {
    e.preventDefault();
    setErr(null);
    try {
      await api.createBudget({month, category, amount: Number(amount)});
      await load();
    } 
    catch (e) {
      setErr(e.message);
    }
 }
  //delete budget
  async function del(id) {
    setErr(null);
    try {
      await api.deleteBudget(id);
      await load();
    } 
    catch (e) {
      setErr(e.message);
    }
 }
  //calculate total budgeted amount
  const total = useMemo(() => items.reduce((s, x) => s + Number(x.amount || 0), 0), [items]);

  return (
    // Page layout
    <div style={{display: 'grid', gap: 12}}>
      <div className="card">
        <div style={{display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap'}}>
          <div>
            <div style={{fontSize: 18, fontWeight: 800}}>Budgets</div>
          </div>
          <div style={{display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap'}}>
            <input
              value={month}
              onChange={(e) => setMonth(e.target.value)}
              placeholder="YYYY-MM"
              style={{width: 120}}
            />
            <button className="primary" onClick={load}>Refresh</button>
            <span className="pill">Total: ${total.toFixed(2)}</span>
          </div>
        </div>
      </div>

      {err && (
        <div className="card" style={{borderColor: '#5c2c33', background: '#2a1416'}}>
          {err}
        </div>
      )}
      <div className="grid2">
        <div className="card">
          <div style={{fontWeight: 800}}>Add budget ({month})</div>
          <form onSubmit={addBudget} style={{marginTop: 10, display: 'grid', gap: 10}}>
            <input
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Category"
            />
            <input
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount"
              type="number"
              step="0.01"
            />
            <button className="primary">Create</button>
          </form>
          <small className="muted" style={{display: 'block', marginTop: 10}}>
            Budget usage only counts transactions whose category matches exactly.
          </small>
        </div>

        <div className="card">
          <div style={{fontWeight: 800}}>Budgets list</div>
          <div style={{marginTop: 10}}>
            {(() => {
              if (loading) {
                return <small className="muted">Loading…</small>;
              }

              if (items.length === 0) {
                return <small className="muted">No budgets yet for {month}.</small>;
              }

              return (
                <table className="table">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Amount</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((b) => (
                      <tr key={b.id}>
                        <td><span className="pill">{b.category}</span></td>
                        <td>${Number(b.amount).toFixed(2)}</td>
                        <td>
                          <button className="danger" onClick={() => del(b.id)}>
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              );
            })()}
          </div>
        </div>
      </div>
    </div>
  );
}
