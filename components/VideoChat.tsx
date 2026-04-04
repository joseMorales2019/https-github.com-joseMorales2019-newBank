import React, { useEffect, useRef, useState } from 'react';
import { supabase } from '../supabase';

interface VideoChatProps {
  roomId: string;
  userId: string;
}

export const VideoChat: React.FC<VideoChatProps> = ({ roomId, userId }) => {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const [peers, setPeers] = useState<{ [key: string]: MediaStream }>({});
  const peerConnections = useRef<{ [key: string]: RTCPeerConnection }>({});
  const localStream = useRef<MediaStream | null>(null);
  const channel = useRef<any>(null);

  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const initWebRTC = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStream.current = stream;
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
        }

        channel.current = supabase.channel(`webrtc-${roomId}`);

        channel.current.on('broadcast', { event: 'webrtc' }, async (payload: any) => {
          const { type, senderId, data } = payload.payload;
          if (senderId === userId) return;

          if (type === 'join') {
            if (userId > senderId) {
              if (!peerConnections.current[senderId]) {
                const pc = createPeerConnection(senderId);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                channel.current.send({
                  type: 'broadcast',
                  event: 'webrtc',
                  payload: { type: 'offer', senderId: userId, targetId: senderId, data: offer }
                });
              }
            } else {
              channel.current.send({
                type: 'broadcast',
                event: 'webrtc',
                payload: { type: 'presence', senderId: userId, targetId: senderId }
              });
            }
          } else if (type === 'presence' && payload.payload.targetId === userId) {
            if (userId > senderId) {
              if (!peerConnections.current[senderId]) {
                const pc = createPeerConnection(senderId);
                const offer = await pc.createOffer();
                await pc.setLocalDescription(offer);
                channel.current.send({
                  type: 'broadcast',
                  event: 'webrtc',
                  payload: { type: 'offer', senderId: userId, targetId: senderId, data: offer }
                });
              }
            }
          } else if (type === 'offer' && payload.payload.targetId === userId) {
            let pc = peerConnections.current[senderId];
            if (!pc) {
              pc = createPeerConnection(senderId);
            }
            await pc.setRemoteDescription(new RTCSessionDescription(data));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            channel.current.send({
              type: 'broadcast',
              event: 'webrtc',
              payload: { type: 'answer', senderId: userId, targetId: senderId, data: answer }
            });
          } else if (type === 'answer' && payload.payload.targetId === userId) {
            const pc = peerConnections.current[senderId];
            if (pc) {
              await pc.setRemoteDescription(new RTCSessionDescription(data));
            }
          } else if (type === 'ice-candidate' && payload.payload.targetId === userId) {
            const pc = peerConnections.current[senderId];
            if (pc) {
              await pc.addIceCandidate(new RTCIceCandidate(data));
            }
          } else if (type === 'leave') {
             if (peerConnections.current[senderId]) {
               peerConnections.current[senderId].close();
               delete peerConnections.current[senderId];
             }
             setPeers(prev => {
               const newPeers = { ...prev };
               delete newPeers[senderId];
               return newPeers;
             });
          }
        });

        channel.current.subscribe(async (status: string) => {
          if (status === 'SUBSCRIBED') {
            // Announce presence
            channel.current.send({
              type: 'broadcast',
              event: 'webrtc',
              payload: { type: 'join', senderId: userId }
            });
          }
        });

      } catch (err) {
        console.error("Error accessing media devices.", err);
        setError("No se pudo acceder a la cámara o micrófono.");
      }
    };

    initWebRTC();

    return () => {
      if (localStream.current) {
        localStream.current.getTracks().forEach(track => track.stop());
      }
      Object.values(peerConnections.current).forEach(pc => pc.close());
      if (channel.current) {
        channel.current.send({
          type: 'broadcast',
          event: 'webrtc',
          payload: { type: 'leave', senderId: userId }
        });
        supabase.removeChannel(channel.current);
      }
    };
  }, [roomId, userId]);

  const createPeerConnection = (targetId: string) => {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:global.stun.twilio.com:3478' }
      ]
    });

    peerConnections.current[targetId] = pc;

    if (localStream.current) {
      localStream.current.getTracks().forEach(track => {
        pc.addTrack(track, localStream.current!);
      });
    }

    pc.onicecandidate = (event) => {
      if (event.candidate) {
        channel.current.send({
          type: 'broadcast',
          event: 'webrtc',
          payload: { type: 'ice-candidate', senderId: userId, targetId, data: event.candidate }
        });
      }
    };

    pc.ontrack = (event) => {
      setPeers(prev => ({
        ...prev,
        [targetId]: event.streams[0]
      }));
    };

    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'disconnected' || pc.iceConnectionState === 'failed' || pc.iceConnectionState === 'closed') {
        setPeers(prev => {
          const newPeers = { ...prev };
          delete newPeers[targetId];
          return newPeers;
        });
      }
    };

    return pc;
  };

  if (error) {
    return (
      <div className="text-red-500 text-xs font-bold bg-red-500/10 p-2 rounded-lg border border-red-500/20">
        {error}
      </div>
    );
  }

  return (
    <div className="flex flex-wrap gap-4 justify-center mt-4">
      <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-orange-500/50 bg-black">
        <video ref={localVideoRef} autoPlay playsInline muted className="w-full h-full object-cover" />
        <div className="absolute bottom-1 left-1 bg-black/50 px-1.5 py-0.5 rounded text-[8px] text-white font-bold">Tú</div>
      </div>
      {Object.entries(peers).map(([peerId, stream]) => (
        <VideoPeer key={peerId} stream={stream} peerId={peerId} />
      ))}
    </div>
  );
};

const VideoPeer = ({ stream, peerId }: { stream: MediaStream, peerId: string }) => {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  return (
    <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border-2 border-white/20 bg-black">
      <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
      <div className="absolute bottom-1 left-1 bg-black/50 px-1.5 py-0.5 rounded text-[8px] text-white font-bold">Oponente</div>
    </div>
  );
};
