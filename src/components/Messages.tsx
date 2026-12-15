import { useBack } from '../back';
import { useEffect, useRef, useState } from 'react';
import type { Owner } from '../db';
import type { useMessages } from '../social';
import { Avatar, ago } from './people';
import SwipeRow from './SwipeRow';
import SafetyButton from './SafetyButton';
import { askConfirm } from '../confirm';

interface Props {
  dm: ReturnType<typeof useMessages>;
  partner: Owner | null; // 열려 있는 대화 상대
  onOpen: (o: Owner | null) => void;
  onPerson: (o: Owner) => void;
  onExplore: () => void;
  myId: string;
}

const clock = (iso: string) => new Date(iso).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' });
const day = (iso: string) => new Date(iso).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' });

export default function Messages({ dm, partner, onOpen, onPerson, onExplore, myId }: Props) {
  useBack(!!partner, () => onOpen(null));
  const [swiped, setSwiped] = useState(''); // 삭제 버튼이 나와 있는 줄
  const [failed, setFailed] = useState(false);
  const remove = async (o: Owner) => {
    if (!(await askConfirm(`${o.name}님과의 대화를 삭제할까요? 내 화면에서만 지워지고, 상대방에게는 남아요.`, { ok: '삭제', danger: true }))) return setSwiped('');
    setFailed(false);
    try {
      await dm.remove(o.id);
    } catch (e) {
      console.error(e);
      setFailed(true);
    }
    setSwiped('');
  };
  if (partner) return <Chat key={partner.id} dm={dm} partner={partner} myId={myId} onBack={() => onOpen(null)} onPerson={onPerson} />;

  return (
    <div className="dmlist">
      <h2 className="exh">메시지</h2>
      {dm.error && <p className="warn" role="alert">{dm.error}</p>}
      {failed && <p className="warn" role="alert">삭제하지 못했어요. 잠시 후 다시 시도해 주세요.</p>}
      {!dm.error && dm.threads.length === 0 && (
        <div className="empty slim">
          <p>아직 주고받은 메시지가 없어요.</p>
          <p className="muted small">둘러보기에서 사람을 찾아 책장에 들어간 뒤 "메시지"를 눌러 보세요.</p>
          <button className="primary" onClick={onExplore}>사람 찾기</button>
        </div>
      )}
      {dm.threads.map((t) => {
        const last = t.messages[t.messages.length - 1];
        return (
          <SwipeRow
            key={t.partner.id}
            open={swiped === t.partner.id}
            onOpen={(on) => setSwiped(on ? t.partner.id : '')}
            onDelete={() => remove(t.partner)}
            label={`${t.partner.name}님과의 대화 삭제`}
          >
          <button className={`dmrow ${t.unread ? 'unread' : ''}`} onClick={() => onOpen(t.partner)}>
            <Avatar o={t.partner} />
            <span className="dmtext">
              <strong>{t.partner.name}</strong>
              <span>
                {last.mine ? '나: ' : ''}
                {last.body}
              </span>
            </span>
            <span className="dmmeta">
              <small>{ago(last.at)}</small>
              {t.unread > 0 && <b aria-label={`안 읽은 메시지 ${t.unread}개`}>{t.unread}</b>}
            </span>
          </button>
          </SwipeRow>
        );
      })}
    </div>
  );
}

function Chat({ dm, partner, myId, onBack, onPerson }: { dm: Props['dm']; partner: Owner; myId: string; onBack: () => void; onPerson: (o: Owner) => void }) {
  const thread = dm.threads.find((t) => t.partner.id === partner.id);
  const messages = thread?.messages ?? [];
  const unread = thread?.unread ?? 0;
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const { markRead } = dm;

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [messages.length]);

  useEffect(() => {
    if (unread > 0) markRead(partner.id);
  }, [unread, partner.id, markRead]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    setFailed(false);
    setText('');
    try {
      await dm.send(partner.id, body, partner);
    } catch (ex) {
      console.error(ex);
      setText(body); // 못 보냈으면 쓴 글을 돌려준다
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="chat">
      <header className="chathead">
        <button className="chatback" onClick={onBack} aria-label="대화 목록으로">‹</button>
        <button className="qwho" onClick={() => onPerson(partner)} aria-label={`${partner.name}의 책장 보기`}>
          <Avatar o={partner} />
          <span className="rname">
            <strong>{partner.name}</strong>
            <span className="muted small">@{partner.handle}</span>
          </span>
        </button>
        <SafetyButton who={partner} myId={myId} type="user" />
      </header>

      <div className="chatbody">
        {messages.length === 0 && <p className="muted small center">첫 메시지를 보내 보세요.</p>}
        {messages.map((m, i) => (
          <div key={m.id} className="msgwrap">
            {(i === 0 || day(messages[i - 1].at) !== day(m.at)) && <p className="chatday">{day(m.at)}</p>}
            <div className={`msg ${m.mine ? 'mine' : ''}`}>
              <p>{m.body}</p>
              <small>
                {m.mine && m.read && i === messages.length - 1 ? '읽음, ' : ''}
                {clock(m.at)}
              </small>
            </div>
          </div>
        ))}
        <div ref={end} />
      </div>

      {failed && <p className="warn chatfail" role="alert">보내지 못했어요. 다시 시도해 주세요.</p>}
      <form className="chatform" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="메시지 보내기" aria-label="메시지 입력" />
        <button className="primary" disabled={!text.trim() || busy}>보내기</button>
      </form>
    </div>
  );
}
