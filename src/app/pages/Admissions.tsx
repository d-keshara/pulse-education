import { useState } from 'react';
import { Avatar, Button, Card, Empty, Page, Pill, Segmented, initialsOf, useToast } from '@demo/shell';
import type { Concession } from '@demo/engine-membership';
import type { Application } from '@demo/data';
import { avatarColor } from '../../config.ts';
import { store } from '../../data/store.ts';
import { useModel } from '../model.tsx';
import { concessionLabel, lkr, stampLabel } from '../format.ts';

export function Admissions({ openStudent }: { openStudent: (id: string) => void }) {
  const m = useModel();
  const [tab, setTab] = useState<'new' | 'done'>('new');
  const list = m.doc.applications.filter(a => (tab === 'new' ? a.status === 'new' : a.status !== 'new'));
  const [openId, setOpenId] = useState<string | null>(null);
  const current = list.find(a => a.id === openId) ?? list[0];

  return (
    <Page title="Admissions" sub={<Segmented value={tab} onChange={v => { setTab(v); setOpenId(null); }}
      options={[{ value: 'new', label: `New (${m.doc.applications.filter(a => a.status === 'new').length})` }, { value: 'done', label: 'Handled' }]} />}
      actions={<a className="btn line" href="../apply.html" target="_blank" rel="noreferrer">Open the online form</a>}>
      {list.length ? (
        <div className="split">
          <div className="tbl">
            {list.map(a => (
              <div key={a.id} className={`tr adm-row click${current?.id === a.id ? ' sel' : ''}`} onClick={() => setOpenId(a.id)}>
                <span className="who"><Avatar initials={initialsOf(a.name)} color={avatarColor(a.id)} /><span>{a.name}<small>{a.grade} · {a.school}</small></span></span>
                <span className="end">{a.status === 'new' ? <small className="muted">{stampLabel(a.submittedAt)}</small> : <Pill tone={a.status === 'approved' ? 'paid' : 'mute'}>{a.status}</Pill>}</span>
              </div>
            ))}
          </div>
          {current && <Review key={current.id} app={current} openStudent={openStudent} />}
        </div>
      ) : <Card><Empty icon="admissions">{tab === 'new' ? 'No new applications. Submit one from the public website to see it arrive here.' : 'Nothing handled yet.'}</Empty></Card>}
    </Page>
  );
}

function Review({ app, openStudent }: { app: Application; openStudent: (id: string) => void }) {
  const m = useModel();
  const toast = useToast();
  const [choices, setChoices] = useState<Record<string, Concession | 'skip'>>(Object.fromEntries(app.classIds.map(id => [id, 'full'])));
  const picked = Object.entries(choices).filter(([, c]) => c !== 'skip') as [string, Concession][];
  const monthly = picked.reduce((t, [id, c]) => {
    const fee = m.classById.get(id)?.monthlyFee ?? 0;
    return t + (c === 'free' ? 0 : c === 'half' ? Math.ceil(fee / 2 / 5000) * 5000 : fee);
  }, 0);

  return (
    <Card className="review" title={app.name} extra={<span>{stampLabel(app.submittedAt)}</span>}>
      <dl className="kv">
        <dt>School</dt><dd>{app.school} · {app.grade}</dd>
        <dt>Student mobile</dt><dd>{app.phone}</dd>
        <dt>{app.guardian.relation}</dt><dd>{app.guardian.name} · {app.guardian.phone}</dd>
        {app.note && <><dt>Note</dt><dd>{app.note}</dd></>}
        <dt>Consent</dt><dd>{app.consent ? 'Agreed to the privacy notice' : '—'}</dd>
      </dl>
      <h4>Classes asked for</h4>
      <div className="plist">
        {app.classIds.map(id => {
          const k = m.classById.get(id);
          if (!k) return null;
          return (
            <div key={id}>
              <span>{k.title}<small>{k.batch} · {lkr(k.monthlyFee)} / month · {m.rosterOf(id).length}/{k.capacity} seats</small></span>
              {app.status === 'new' && (
                <span className="end">
                  <Segmented value={choices[id]!} onChange={v => setChoices(c => ({ ...c, [id]: v }))}
                    options={[...(['full', 'half', 'free'] as Concession[]).map(c => ({ value: c as Concession | 'skip', label: concessionLabel[c].replace(' fee', '').replace(' card', '') })), { value: 'skip', label: 'Skip' }]} />
                </span>
              )}
            </div>
          );
        })}
      </div>
      {app.status === 'new' ? (
        <div className="review-foot">
          <span className="muted">Monthly fee {lkr(monthly)}</span>
          <span className="sp" />
          <Button kind="ghost" onClick={async () => { await store.rejectApplication(app.id, 'Office'); toast('Application declined'); }}>Decline</Button>
          <Button kind="fill" icon="check" disabled={!picked.length} onClick={async () => {
            const s = await store.approveApplication(app.id, picked.map(([classId, concession]) => ({ classId, concession })), 'Office');
            toast(<>Admitted as <b>{s.indexNo}</b> · welcome message sent on WhatsApp</>);
            openStudent(s.id);
          }}>Approve and admit</Button>
        </div>
      ) : app.studentId ? <Button onClick={() => openStudent(app.studentId!)}>Open student</Button> : null}
    </Card>
  );
}
