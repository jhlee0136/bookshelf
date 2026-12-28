import { createPortal } from 'react-dom';
import { useBack } from '../back';
import { useEscape } from '../useEscape';

// 문의받을 이메일 주소. 비어 있으면 '준비 중'으로 보인다
const CONTACT = '';
const SINCE = '2026년 12월 11일';

export default function Privacy({ onClose }: { onClose: () => void }) {
  useBack(true, onClose);
  useEscape(onClose);

  return createPortal(
    <div className="overlay" onClick={(e) => { e.stopPropagation(); onClose(); }}>
      <article className="dialog privacy" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="개인정보 처리방침">
        <h2>개인정보 처리방침</h2>
        <p>‘읽은 책장’은 독서 기록에 필요한 정보만 받고, 광고에 쓰거나 팔지 않습니다.</p>

        <h3>받는 정보</h3>
        <ul>
          <li>구글로 로그인할 때: 이름, 이메일 주소, 프로필 사진</li>
          <li>직접 정하는 프로필: ID, 이름, 소개, 사진</li>
          <li>독서 기록: 책, 읽은 날짜, 별점, 감상, 수집한 문장과 생각, 읽고 싶은 책, 읽기 목표</li>
          <li>다른 사람과 나눈 것: 팔로우, 좋아요, 댓글, 메시지, 함께 읽기 모임의 글과 약속</li>
          <li>휴대폰 알림을 켰을 때: 알림을 보낼 기기의 주소 (끄거나 로그아웃하면 지웁니다)</li>
        </ul>

        <h3>쓰는 곳</h3>
        <p>로그인한 사람을 구별하고, 기록을 저장해 보여 주고, 팔로우·댓글·모임 같은 기능과 알림을 제공하는 데에만 씁니다.</p>

        <h3>다른 사람에게 보이는 것</h3>
        <ul>
          <li>ID, 이름, 소개, 프로필 사진은 다른 이용자에게 보입니다.</li>
          <li>책과 문장은 처음에는 나만 볼 수 있고, 공개로 바꾼 것만 보입니다.</li>
          <li>모임에 쓴 글은 그 모임의 규칙에 따라 다른 이용자에게 보입니다.</li>
          <li>메시지는 주고받는 두 사람에게만 보입니다.</li>
          <li>서비스를 고치거나 문제를 해결할 때 운영자가 저장된 정보를 확인할 수 있습니다.</li>
        </ul>

        <h3>정보를 맡기거나 보내는 곳</h3>
        <ul>
          <li>Supabase: 로그인, 기록과 사진 저장, 책 검색 요청 전달 (서버는 아일랜드에 있습니다)</li>
          <li>GitHub: 웹사이트 운영</li>
          <li>Google: 로그인, 글꼴 제공</li>
          <li>카카오, 국립중앙도서관: 책을 찾을 때 검색어와 책 번호만 보냅니다.</li>
          <li>예스24: 책장에 책등 그림을 꽂을 때 책 번호를 보냅니다. 그림은 예스24에서 바로 받으므로 접속 주소(IP)가 예스24에 전달됩니다.</li>
          <li>jsDelivr: 글꼴과 글자 인식에 필요한 파일 제공</li>
          <li>Apple, Google 등의 알림 서버: 휴대폰 알림을 켠 경우, 알림 문구를 암호화해 전달합니다.</li>
        </ul>
        <p>사진에서 문장을 가져올 때의 글자 인식과 바코드 읽기는 이 기기 안에서 이루어지며, 그 사진과 카메라 화면은 저장하거나 보내지 않습니다.</p>

        <h3>이 기기에 저장하는 것</h3>
        <p>로그인 상태와 화면 설정(밤 화면, 책장 정리 방식 등)을 브라우저에 저장합니다.</p>

        <h3>보관과 삭제</h3>
        <p>기록은 지우기 전까지, 늦어도 탈퇴할 때까지 보관합니다. 책과 문장은 앱에서 바로 지울 수 있습니다. 계정을 없애거나 내 정보를 확인·수정하려면 아래로 알려 주세요.</p>

        <h3>문의</h3>
        <p>{CONTACT ? <a href={`mailto:${CONTACT}`}>{CONTACT}</a> : '문의받을 연락처를 준비하고 있습니다.'}</p>
        <p className="muted small">시행일: {SINCE}</p>

        <div className="actions">
          <button type="button" className="primary" onClick={onClose}>닫기</button>
        </div>
      </article>
    </div>,
    document.body,
  );
}
