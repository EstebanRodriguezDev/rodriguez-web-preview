/* Cloudflare explicit rendering: https://developers.cloudflare.com/turnstile/get-started/client-side-rendering/ */
( () => {
	const formSelector = '[data-contact-form]';
	const margin = 300;
	const readMessages = ( form, widget ) => {
		const raw = widget?.getAttribute?.( 'data-rw-turnstile-messages' )
			|| form?.querySelector?.( '.rw-contact-form__turnstile' )?.getAttribute?.( 'data-rw-turnstile-messages' )
			|| form?.getAttribute?.( 'data-rw-turnstile-messages' )
			|| '';
		try {
			const parsed = JSON.parse( raw );
			return {
				waiting: String( parsed?.waiting || '' ),
				failed: String( parsed?.failed || '' ),
				errored: String( parsed?.errored || '' ),
			};
		} catch {
			return { waiting: '', failed: '', errored: '' };
		}
	};
	const waitLimit = 20000;
	const forms = new Map();
	for ( const form of document.querySelectorAll( formSelector ) ) {
		const widget = form.querySelector( '.cf-turnstile' );
		if ( widget ) {
			forms.set( form, {
				form,
				widget,
				messages: readMessages( form, widget ),
				button: form.querySelector( 'button[type="submit"]' ),
				timer: null,
				status: form.querySelector( '[data-rw-turnstile-status]' ),
				panel: form.closest( '.rw-contact-panel__panel' ),
				demanded: false,
				rendered: false,
				waitingForSubmit: false,
			} );
		}
	}
	if ( ! forms.size ) return;

	let script;
	let observer;
	const provider = () => typeof window.turnstile?.render === 'function' && window.turnstile;
	// Busy state while a clicked submit waits for its token.
	const setBusy = ( item, busy ) => {
		if ( ! item.button ) return;
		item.button.disabled = busy;
		if ( busy ) item.button.setAttribute( 'aria-busy', 'true' );
		else item.button.removeAttribute( 'aria-busy' );
	};
	const stopWaiting = ( item, message ) => {
		window.clearTimeout?.( item.timer );
		item.timer = null;
		item.waitingForSubmit = false;
		setBusy( item, false );
		item.status.textContent = message;
	};
	// The visitor already clicked submit: send once, as soon as the token exists.
	const submitWhenReady = ( item ) => {
		stopWaiting( item, '' );
		if ( typeof item.form.requestSubmit === 'function' ) item.form.requestSubmit();
		else item.form.submit();
	};
	const visible = ( form, item ) => ! item.panel?.hidden && form.getClientRects().length > 0;
	const visibleForProximity = ( form, item ) => visible( form, item ) && ( ! item.panel ||
		item.panel.closest( '.rw-contact-panel' ).querySelector( '.rw-contact-panel__open' )?.getAttribute( 'aria-expanded' ) === 'true' );

	function renderDemanded() {
		const turnstile = provider();
		if ( ! turnstile ) return;
		for ( const [ form, item ] of forms ) {
			if ( ! item.demanded || item.rendered || ! visible( form, item ) ) continue;
			const { widget, status } = item;
			const { sitekey, action, language, appearance } = widget.dataset;
			try {
				// Keep the actual .cf-turnstile container for the form view's reset(container).
				const id = turnstile.render( widget, {
					sitekey, action, language, appearance,
					callback: () => {
						if ( ! item.waitingForSubmit ) {
							status.textContent = '';
							return;
						}
						if ( form.querySelector( '[name="cf-turnstile-response"]' )?.value.trim() ) submitWhenReady( item );
					},
					'expired-callback': () => {
						const response = form.querySelector( '[name="cf-turnstile-response"]' );
						if ( response ) response.value = '';
						if ( item.waitingForSubmit ) status.textContent = item.messages.waiting;
					},
					'error-callback': () => {
						// Default Cloudflare widget retry remains active.
						stopWaiting( item, item.messages.errored );
					},
				} );
				item.rendered = typeof id === 'string';
			} catch {
				// Retry the render on the next request for this form.
			}
			if ( item.rendered ) observer?.unobserve( form );
			else stopWaiting( item, item.messages.failed );
		}
	}

	function demand( item ) {
		if ( item.rendered ) return;
		item.demanded = true;
		if ( provider() ) {
			renderDemanded();
			return;
		}
		if ( script ) return;

		const tag = document.createElement( 'script' );
		script = tag;
		const fail = () => {
			tag.remove();
			script = null;
			for ( const candidate of forms.values() ) {
				if ( candidate.demanded && ! candidate.rendered ) stopWaiting( candidate, candidate.messages.failed );
			}
		};
		tag.async = true;
		tag.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
		tag.onload = () => provider() ? renderDemanded() : fail();
		tag.onerror = fail;
		document.head.append( tag );
	}

	if ( typeof window.IntersectionObserver === 'function' ) {
		observer = new window.IntersectionObserver( ( entries ) => {
			for ( const { target, isIntersecting } of entries ) {
				const item = forms.get( target );
				if ( isIntersecting && visibleForProximity( target, item ) ) demand( item );
			}
		}, { rootMargin: `${ margin }px 0px` } );
		for ( const form of forms.keys() ) observer.observe( form );
	} else {
		let queued = false;
		const near = () => {
			queued = false;
			for ( const [ form, item ] of forms ) {
				if ( item.rendered || ! visibleForProximity( form, item ) ) continue;
				const { top, bottom } = form.getBoundingClientRect();
				if ( top <= window.innerHeight + margin && bottom >= -margin ) demand( item );
			}
		};
		const scheduleNear = () => {
			if ( queued ) return;
			queued = true;
			window.requestAnimationFrame( near );
		};
		window.addEventListener( 'scroll', scheduleNear, { passive: true } );
		window.addEventListener( 'resize', scheduleNear );
		near();
	}

	const demandAt = ( id ) => {
		if ( ! id ) return;
		const target = document.getElementById( id );
		if ( ! target ) return;
		for ( const [ form, item ] of forms ) {
			if ( form === target || target.contains( form ) || form.contains( target ) ) demand( item );
		}
	};
	const demandHash = ( hash ) => {
		let id;
		try { id = decodeURIComponent( hash.slice( 1 ) ); } catch { return; }
		demandAt( id );
	};
	window.addEventListener( 'hashchange', () => demandHash( window.location.hash ) );
	demandHash( window.location.hash );

	document.addEventListener( 'click', ( event ) => {
		const opener = event.target.closest?.( '.rw-contact-panel__open, [data-rw-open-contact], a[href^="#"]' );
		if ( ! opener ) return;
		const id = opener.getAttribute( 'aria-controls' );
		if ( id ) demandAt( id );
		else demandHash( opener.getAttribute( 'href' ) || '' );
		// The disclosure remains owned by the existing panel and can reveal after capture.
		window.requestAnimationFrame( renderDemanded );
	}, true );
	document.addEventListener( 'focusin', ( event ) => {
		const item = forms.get( event.target.closest?.( formSelector ) );
		if ( item ) demand( item );
	} );
	const waitForToken = ( item ) => {
		window.clearTimeout?.( item.timer );
		item.waitingForSubmit = true;
		item.status.textContent = item.messages.waiting;
		setBusy( item, true );
		item.timer = window.setTimeout?.( () => {
			if ( item.waitingForSubmit ) stopWaiting( item, item.messages.errored );
		}, waitLimit );
		demand( item );
	};
	document.addEventListener( 'rw-turnstile-wait', ( event ) => {
		const item = forms.get( event.target );
		if ( ! item ) return;
		event.preventDefault();
		waitForToken( item );
	} );
	document.addEventListener( 'submit', ( event ) => {
		const form = event.target;
		const item = forms.get( form );
		if ( ! item ) return;
		if ( form.querySelector( '[name="cf-turnstile-response"]' )?.value.trim() ) {
			if ( item.waitingForSubmit ) stopWaiting( item, '' );
			return;
		}
		// Enhanced forms let the view validate before it asks the loader to wait.
		if ( form.noValidate ) return;
		event.preventDefault();
		waitForToken( item );
	}, true );
} )();
