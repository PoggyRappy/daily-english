// 點首頁頭像打開的冒險者面板：個人檔案與小芽成長紀錄、等級與獎勵、換裝。三個分頁放在同一個面板，不增加新畫面。
import { useEffect, useState } from 'react';
import { fromDateKey, todayKey } from '../dates';
import { allSessions, allWords } from '../db';
import { levelInfo, levelStart, mastery, REWARDS, stageFor, unlocked, type Reward } from '../game';
import { Icon } from '../icons';
import type { MascotAccessory, MascotColor } from '../look';
import { Mascot } from '../Mascot';
import { updateLook, usePlayer } from '../player';
import { profileStats, type ProfileStats } from '../stats';

type Tab = 'me' | 'levels' | 'dress';

const COLORS: { id: MascotColor; name: string; swatch: string }[] = [
  { id: 'mint', name: '薄荷綠', swatch: '#6fe3d3' },
  { id: 'sky', name: '天空藍', swatch: '#7cc8ff' },
  { id: 'sakura', name: '櫻花粉', swatch: '#ffb3c8' },
  { id: 'sunset', name: '夕陽橘', swatch: '#ffb870' },
  { id: 'lavender', name: '薰衣草紫', swatch: '#c4a8ff' },
];
const ACCESSORIES: { id: MascotAccessory; name: string }[] = [
  { id: 'none', name: '不戴' },
  { id: 'scarf', name: '紅圍巾' },
  { id: 'glasses', name: '圓眼鏡' },
  { id: 'hat', name: '冒險帽' },
  { id: 'crown', name: '小皇冠' },
];
const STAGE_NAMES = ['', '嫩芽', '花苞', '開花', '金色花冠'];
const REWARD_ICON: Record<Reward['kind'], string> = { evolve: 'sparkle', color: 'palette', accessory: 'gift', perk: 'shield' };

const md = (d: string) => {
  const x = fromDateKey(d);
  return `${x.getFullYear()}/${x.getMonth() + 1}/${x.getDate()}`;
};

export function ProfileSheet(props: { onClose: () => void }) {
  const p = usePlayer();
  const [tab, setTab] = useState<Tab>('me');
  const [stats, setStats] = useState<ProfileStats | null>(null);
  const lv = levelInfo(p.totalXp);
  const stage = stageFor(p.level);
  const nextReward = REWARDS.find((r) => r.level > p.level);

  useEffect(() => {
    (async () => {
      const [sessions, words] = await Promise.all([allSessions(), allWords()]);
      setStats(profileStats(sessions, words.map((w) => ({ ...w, mastered: mastery(w) === 'mastered' })), todayKey()));
    })();
  }, []);

  const colors = unlocked(p.level, 'color');
  const accs = unlocked(p.level, 'accessory');
  const lockLevel = (kind: 'color' | 'accessory', id: string) => REWARDS.find((r) => r.kind === kind && r.id === id)?.level ?? 1;

  return (
    <div className="modal-bg" onClick={props.onClose}>
      <div className="modal profile" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="冒險者面板">
        <div className="profile-head">
          <Mascot size={88} mood="cheer" look={p.look} stage={stage} />
          <div>
            <div className="p-lv">Lv.{p.level}</div>
            <div className="muted">小芽・{STAGE_NAMES[stage]}型態</div>
            <div className="bar">
              <i style={{ width: `${Math.min(100, (lv.into / lv.need) * 100)}%` }} />
            </div>
            <div className="muted small">
              還差 <b>{lv.need - lv.into}</b> XP 升到 Lv.{p.level + 1}
            </div>
          </div>
        </div>

        <div className="tabs" role="tablist">
          {(
            [
              ['me', '冒險者'],
              ['levels', '等級獎勵'],
              ['dress', '換裝'],
            ] as [Tab, string][]
          ).map(([id, label]) => (
            <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
              {label}
            </button>
          ))}
        </div>

        {tab === 'me' && stats && (
          <>
            <div className="p-grid">
              <div>
                <b>{p.totalXp}</b>
                <span>總經驗值</span>
              </div>
              <div>
                <b>{stats.rounds}</b>
                <span>完成輪數</span>
              </div>
              <div>
                <b>{stats.studyDays}</b>
                <span>練習天數</span>
              </div>
              <div>
                <b>{stats.longestStreak}</b>
                <span>最長連續</span>
              </div>
              <div>
                <b>{stats.words}</b>
                <span>收集單字</span>
              </div>
              <div>
                <b>{stats.mastered}</b>
                <span>精熟單字</span>
              </div>
            </div>
            <h3 className="p-sub">小芽的成長紀錄</h3>
            <ul className="p-facts">
              <li>
                <Icon name="calendar" size={18} />
                {stats.firstDate ? `${md(stats.firstDate)} 第一次見面，一起冒險 ${stats.daysTogether} 天` : '還沒開始第一輪冒險'}
              </li>
              {stats.bestDay && (
                <li>
                  <Icon name="trophy" size={18} />
                  最棒的一天：{md(stats.bestDay.date)}，拿到 {stats.bestDay.xp} XP
                </li>
              )}
              {stats.favourite && (
                <li>
                  <Icon name="heart" size={18} />
                  最拿手的字：<b lang="en">{stats.favourite.word}</b>（答對 {stats.favourite.correct} 次）
                </li>
              )}
              {p.freezes.length > 0 && (
                <li>
                  <Icon name="shield" size={18} />
                  連續保護用過 {p.freezes.length} 次，最近一次 {md(p.freezes[p.freezes.length - 1])}
                </li>
              )}
              {nextReward && (
                <li>
                  <Icon name="gift" size={18} />
                  下一個獎勵：Lv.{nextReward.level}「{nextReward.name}」
                </li>
              )}
            </ul>
          </>
        )}

        {tab === 'levels' && (
          <>
            <p className="muted small">每升一級需要的經驗值越來越多（多 100 XP）。答對一題 10 XP，完成一輪約 100–200 XP。</p>
            <ul className="reward-list">
              {REWARDS.map((r) => {
                const got = r.level <= p.level;
                return (
                  <li key={`${r.kind}${r.id}`} className={got ? 'got' : ''}>
                    <span className="r-lv">Lv.{r.level}</span>
                    <Icon name={got ? REWARD_ICON[r.kind] : 'lock'} size={22} />
                    <span className="r-text">
                      <b>{r.name}</b>
                      <small>{r.desc}</small>
                    </span>
                    <span className="r-xp">{got ? '已解鎖' : `${levelStart(r.level)} XP`}</span>
                  </li>
                );
              })}
            </ul>
          </>
        )}

        {tab === 'dress' && (
          <>
            <h3 className="p-sub">顏色</h3>
            <div className="dress-row">
              {COLORS.map((c) => {
                const ok = colors.includes(c.id);
                return (
                  <button
                    key={c.id}
                    className={`swatch ${p.look.color === c.id ? 'on' : ''}`}
                    disabled={!ok}
                    onClick={() => updateLook({ ...p.look, color: c.id })}
                    aria-label={ok ? c.name : `${c.name}（Lv.${lockLevel('color', c.id)} 解鎖）`}
                  >
                    <i style={{ background: c.swatch }}>{!ok && <Icon name="lock" size={16} />}</i>
                    <span>{ok ? c.name : `Lv.${lockLevel('color', c.id)}`}</span>
                  </button>
                );
              })}
            </div>
            <h3 className="p-sub">配件</h3>
            <div className="dress-row">
              {ACCESSORIES.map((a) => {
                const ok = accs.includes(a.id);
                return (
                  <button
                    key={a.id}
                    className={`acc ${p.look.accessory === a.id ? 'on' : ''}`}
                    disabled={!ok}
                    onClick={() => updateLook({ ...p.look, accessory: a.id })}
                  >
                    <Mascot size={40} look={{ color: p.look.color, accessory: a.id }} stage={stage} />
                    <span>{ok ? a.name : `Lv.${lockLevel('accessory', a.id)}`}</span>
                  </button>
                );
              })}
            </div>
          </>
        )}

        <button className="btn secondary" onClick={props.onClose}>
          關閉
        </button>
      </div>
    </div>
  );
}
