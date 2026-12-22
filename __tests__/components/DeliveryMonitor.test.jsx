import {render, screen, fireEvent, waitFor} from '@testing-library/react';
import DeliveryMonitor from '@/components/ui/DeliveryMonitor';

test('renders a split stream, exposes chart values and stops in a hidden tab', async () => {
  const original = global.fetch;
  const frame = 'data: ' + JSON.stringify({
    at: Date.now(), backlog: 2, delivered: 1, latency_ms: 53,
    hours: [{start: 12, sent: 5}, {start: 123, sent: 1, failed: 2}],
    peers: [{host: 'peer.invalid', state: 'Healthy', at: Date.now()}],
    incidents: [{host: 'peer.invalid',kind: 'Recovered',at: Date.now()}]
  }) + '\n\n';
  const chunks = [frame.slice(0,14),frame.slice(14)];
  let signal;
  global.fetch = jest.fn(async (_, options) => {
    signal = options.signal;
    return {ok:true,headers:{get:()=> 'text/event-stream'},body:{getReader:()=>({
      read:async()=>chunks.length ? {value:new TextEncoder().encode(chunks.shift())} :
        new Promise(resolve=>signal.addEventListener('abort',()=>resolve({done:true}))),
      cancel:async()=>{}
    })}};
  });
  const view = render(<DeliveryMonitor/>);
  try {
    expect(await screen.findByText('Healthy')).toBeVisible();
    expect(screen.getByText('Recovered')).toBeVisible();
    expect(screen.getByText('53 ms')).toBeVisible();
    expect(screen.getByRole('button',{name:/1 sent, 2 failed/})).toBeVisible();
    const previous = screen.getByRole('button',{name: 'Previous hour'});
    fireEvent.click(previous);
    expect(screen.getByText('5 sent')).toBeVisible();
    expect(previous).toBeDisabled();
    fireEvent.click(screen.getByRole('button',{name: 'Next hour'}));
    expect(screen.getByText('1 sent')).toBeVisible();
    fireEvent.click(screen.getByRole('button',{name: 'Pause'}));
    expect(signal.aborted).toBe(true);
    chunks.push(frame);
    fireEvent.click(screen.getByRole('button',{name: 'Reconnect'}));
    expect(await screen.findByText('Live')).toBeVisible();
    expect(signal.aborted).toBe(false);
    Object.defineProperty(document,'hidden',{configurable:true,value:true});
    fireEvent(document,new Event('visibilitychange'));
    await waitFor(()=>expect(signal.aborted).toBe(true));
    expect(screen.getByText('Paused')).toBeVisible();
    expect(global.fetch).toHaveBeenCalledTimes(2);
  } finally {
    view.unmount();
    delete document.hidden;
    global.fetch = original;
  }
});
