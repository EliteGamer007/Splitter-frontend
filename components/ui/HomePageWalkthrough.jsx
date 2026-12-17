'use client';

import React, { useState, useEffect } from 'react';
import { X, ArrowRight, ArrowLeft, CircleHelp } from 'lucide-react';

const WALKTHROUGH_STEPS = [
  {title:'Choose a feed', highlight:'.nav-center',
    message:'Following shows your timeline. Local shows public posts on your server. Federated shows posts received from other servers.'},
  {title:'Share a post', highlight:'.post-create',
    message:'Attach an image, choose who can see your post and set an expiry if you want it to disappear later.'},
  {title:'Read the conversation', highlight:'.posts-list',
    message:'The most liked reply appears under each discussion. Open it to read the full thread or write your own reply.'},
  {title:'Find someone', highlight:'.nav-search',
    message:'Search by name, try a #topic or enter a full address like @alice@example.org to look on another server.'},
  {title:'Your profile', highlight:'.nav-btn-profile',
    message:'Open your avatar to edit your profile, see your posts and manage follow requests.'},
  {title:'Keep your keys', highlight:'.security-btn',
    message:'Use Security to export a recovery file. You’ll need it to read encrypted messages on another device.'},
  {title:'Private messages', highlight:'.messages-btn',
    message:'Check the encryption status above a conversation. Both people need keys to exchange encrypted messages.'},
];

export default function HomePageWalkthrough() {
  const [currentStep, setCurrentStep] = useState(0);
  const [isVisible, setIsVisible] = useState(false);
  const [hasCompletedBefore, setHasCompletedBefore] = useState(false);

  useEffect(() => {
    const shouldReplay = localStorage.getItem('homepage-walkthrough-replay');
    
    if (shouldReplay === 'true') {
      setIsVisible(true);
      localStorage.removeItem('homepage-walkthrough-replay');
    } else {
      setHasCompletedBefore(true);
    }
  }, []);

  useEffect(() => {
    if (!isVisible) return;
    
    const step = WALKTHROUGH_STEPS[currentStep];
    
    // Remove previous highlights
    document.querySelectorAll('.walkthrough-highlight').forEach(el => {
      el.classList.remove('walkthrough-highlight');
    });

    // Add highlight to current element
    if (step.highlight) {
      const timer = setTimeout(() => {
        const element = [...document.querySelectorAll(step.highlight)].find(node=>node.getClientRects().length);
        if (element) {
          element.classList.add('walkthrough-highlight');
          element.scrollIntoView({ behavior: 'instant', block: 'center' });
        }
      }, 100);
      
      return () => clearTimeout(timer);
    }

    return () => {
      document.querySelectorAll('.walkthrough-highlight').forEach(el => {
        el.classList.remove('walkthrough-highlight');
      });
    };
  }, [currentStep, isVisible]);

  const handleNext = () => {
    if (currentStep < WALKTHROUGH_STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    } else {
      handleComplete();
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  const handleComplete = () => {
    localStorage.setItem('homepage-walkthrough-completed', 'true');
    document.querySelectorAll('.walkthrough-highlight').forEach(el => {
      el.classList.remove('walkthrough-highlight');
    });
    setHasCompletedBefore(true);
    setIsVisible(false);
  };

  if (!isVisible) {
    if (hasCompletedBefore) {
      return (
        <button
          onClick={() => {
            setCurrentStep(0);
            setIsVisible(true);
          }}
          aria-label="Replay walkthrough"
          className="walkthrough-replay"
          title="Replay walkthrough"
        >
          <CircleHelp size={18} color="var(--text-primary)" />
        </button>
      );
    }
    return null;
  }

  const step = WALKTHROUGH_STEPS[currentStep];

  return (
    <aside className="feed-guide" aria-label="Feed guide">
      <div><small>{currentStep + 1} / {WALKTHROUGH_STEPS.length}</small>
        <button aria-label="Close guide" onClick={handleComplete}><X size={16}/></button>
      </div>
      <h3>{step.title}</h3>
      <p>{step.message}</p>
      <div>
        <button onClick={handlePrevious} disabled={!currentStep}><ArrowLeft size={15}/> Back</button>
        <button onClick={handleNext}>{currentStep === WALKTHROUGH_STEPS.length - 1 ? 'Done' : 'Next'} <ArrowRight size={15}/></button>
      </div>
    </aside>
  );
}
