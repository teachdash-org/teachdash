package com.teachdash.common;

import org.springframework.boot.web.server.autoconfigure.ServerProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.savedrequest.NullRequestCache;
import org.springframework.security.web.csrf.CookieCsrfTokenRepository;
import org.springframework.security.web.csrf.CsrfException;
import org.springframework.security.web.csrf.CsrfFilter;
import org.springframework.security.web.csrf.CsrfToken;
import org.springframework.security.web.csrf.CsrfTokenRequestAttributeHandler;
import org.springframework.security.web.csrf.CsrfTokenRepository;

import com.teachdash.accounts.api.SessionRevocationFilter;
import com.teachdash.accounts.persistence.UserRepository;

import jakarta.servlet.DispatcherType;
import jakarta.servlet.http.HttpServletRequest;

@Configuration(proxyBeanMethods = false)
class SecurityConfig {

	@Bean
	PasswordEncoder passwordEncoder() {
		return PasswordEncoderFactories.createDelegatingPasswordEncoder();
	}

	// Login is done by AuthController; this bean only stops Boot generating a default user and password.
	@Bean
	UserDetailsService noUserDetailsService() {
		return username -> {
			throw new UsernameNotFoundException("login uses /api/auth/login");
		};
	}

	@Bean
	CsrfTokenRepository csrfTokenRepository(ServerProperties serverProperties) {
		Boolean secure = serverProperties.getServlet().getSession().getCookie().getSecure();
		CookieCsrfTokenRepository repository = CookieCsrfTokenRepository.withHttpOnlyFalse();
		repository.setCookieCustomizer(cookie -> {
			cookie.sameSite("Lax");
			if (secure != null) {
				cookie.secure(secure);
			}
		});
		return repository;
	}

	@Bean
	SecurityFilterChain filterChain(
			HttpSecurity http,
			CsrfTokenRepository csrfRepository,
			UserRepository users) throws Exception {
		return http
				.authorizeHttpRequests(requests -> requests
						.dispatcherTypeMatchers(DispatcherType.ASYNC).permitAll()
						.requestMatchers("/api/admin/**").hasRole("ADMIN")
						.requestMatchers("/api/teacher/**").hasRole("TEACHER")
						.requestMatchers("/api/student/**").hasRole("STUDENT")
						.requestMatchers("/api/plans", "/api/plans/**").hasAnyRole("ADMIN", "TEACHER")
						.requestMatchers(HttpMethod.POST, "/api/auth/login", "/api/password-links",
								"/api/password-links/check", "/api/password-resets",
								"/api/join-links/preview", "/api/join-links/join",
								"/api/email-verifications")
						.permitAll()
						.requestMatchers(HttpMethod.GET, "/api/languages").permitAll()
						.requestMatchers("/actuator/health", "/actuator/health/**", "/error").permitAll()
						.anyRequest().authenticated())
				.csrf(csrf -> csrf
						.csrfTokenRequestHandler(new HeaderOnlyCsrfTokenRequestHandler())
						.csrfTokenRepository(csrfRepository))
				.addFilterAfter(new SessionRevocationFilter(users), CsrfFilter.class)
				.requestCache(cache -> cache.requestCache(new NullRequestCache()))
				.logout(AbstractHttpConfigurer::disable)
				.exceptionHandling(errors -> errors
						.authenticationEntryPoint((request, response, exception) -> ProblemJson.write(response, 401,
								"Unauthorized", "UNAUTHENTICATED"))
						.accessDeniedHandler((request, response, exception) -> ProblemJson.write(response, 403,
								"Forbidden", deniedCode(exception))))
				.build();
	}

	/**
	 * Like the SPA handler but reads the token only from the header. The default falls back to
	 * request.getParameter, which makes Tomcat parse a whole multipart body before the 403.
	 */
	private static final class HeaderOnlyCsrfTokenRequestHandler extends CsrfTokenRequestAttributeHandler {

		HeaderOnlyCsrfTokenRequestHandler() {
			setCsrfRequestAttributeName(null);
		}

		@Override
		public String resolveCsrfTokenValue(HttpServletRequest request, CsrfToken csrfToken) {
			return request.getHeader(csrfToken.getHeaderName());
		}
	}

	private static String deniedCode(Exception exception) {
		return exception instanceof CsrfException ? "CSRF_INVALID" : "FORBIDDEN";
	}
}
