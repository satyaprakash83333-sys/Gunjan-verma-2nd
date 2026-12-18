import React from 'react';
import { Phone, PhoneIncoming, PhoneMissed, PhoneOutgoing, Video } from 'lucide-react';
import { CallSession, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { formatConversationTime, formatDuration } from '../utils/formatters';

interface CallHistoryPanelProps {
  currentUser: UserProfile;
  calls: CallSession[];
  usersCache: Record<string, UserProfile>;
  onStartCall: (target: UserProfile, callType: 'voice' | 'video') => void;
}

export const CallHistoryPanel: React.FC<CallHistoryPanelProps> = ({
  currentUser,
  calls,
  usersCache,
  onStartCall,
}) => {
  return (
    <div className="h-full overflow-y-auto p-4 sm:p-6 max-w-4xl mx-auto w-full space-y-4">
      <div>
        <h2 className="text-lg font-bold text-slate-900 dark:text-white">Call History</h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Recent voice, video, and screen-sharing calls
        </p>
      </div>

      {calls.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center">
          <p className="text-sm font-medium text-slate-700 dark:text-slate-300">No calls yet</p>
          <p className="text-xs text-slate-500 mt-1">
            Start a voice or video call from any conversation or friend card.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl divide-y divide-slate-100 dark:divide-slate-800">
          {calls.map((c) => {
            const isOutgoing = c.callerId === currentUser.uid;
            const peerUid = isOutgoing ? c.calleeId : c.callerId;
            const peerUser = usersCache[peerUid];
            const peerName = peerUser?.displayName || (isOutgoing ? c.calleeName : c.callerName);
            const peerPhoto = peerUser?.photoURL || (isOutgoing ? c.calleePhoto : c.callerPhoto);
            const isMissedOrRejected = c.status === 'missed' || c.status === 'rejected';

            return (
              <div key={c.id} className="p-3.5 sm:p-4 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Avatar src={peerPhoto} name={peerName} size="md" />
                  <div className="min-w-0">
                    <p
                      className={`text-sm font-semibold truncate ${
                        isMissedOrRejected && !isOutgoing
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-900 dark:text-white'
                      }`}
                    >
                      {peerName}
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 font-mono-tabular">
                      {isMissedOrRejected ? (
                        <PhoneMissed className="w-3.5 h-3.5 text-rose-500" />
                      ) : isOutgoing ? (
                        <PhoneOutgoing className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <PhoneIncoming className="w-3.5 h-3.5 text-teal-600" />
                      )}
                      <span>
                        {c.callType === 'video' ? 'Video' : 'Voice'} ·{' '}
                        {c.durationSec > 0 ? formatDuration(c.durationSec) : c.status} ·{' '}
                        {formatConversationTime(c.createdAt)}
                      </span>
                    </div>
                  </div>
                </div>

                {peerUser && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onStartCall(peerUser, 'voice')}
                      aria-label="Voice call back"
                      className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      <Phone className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartCall(peerUser, 'video')}
                      aria-label="Video call back"
                      className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 min-h-[40px] min-w-[40px] flex items-center justify-center"
                    >
                      <Video className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
