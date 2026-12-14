<?php
/**
 * REST routes for loading and saving a whole FORM, and its edit lock.
 *
 * @package Blakol\Configurator
 */
declare(strict_types=1);
namespace Blakol\Configurator\Api;
use Blakol\Configurator\Database\Cache;
use Blakol\Configurator\Database\Repository\FormRepository;
use Blakol\Configurator\Forms\FormLock;
use Blakol\Configurator\Forms\GraphPlan;
use WP_Error;
use WP_REST_Request;
use WP_REST_Response;
use WP_REST_Server;
defined( 'ABSPATH' ) || exit;
final class FormGraphController {
	private FormRepository $forms;
	private Cache $cache;
	private FormLock $lock;
	public function __construct( FormRepository $forms, Cache $cache, FormLock $lock ) {
		$this->forms = $forms;
		$this->cache = $cache;
		$this->lock  = $lock;
	}
	public function register(): void {
		add_action( 'rest_api_init', [ $this, 'register_routes' ] );
	}
	public function register_routes(): void {
		register_rest_route(
			RestController::NAMESPACE,
			'/forms/(?P<id>[\d]+)/graph',
			[
				[
					'methods'             => WP_REST_Server::READABLE,
					'callback'            => [ $this, 'get_graph' ],
					'permission_callback' => [ $this, 'can_manage' ],
					'args'                => Schema\FormSchema::id_arg(),
				],
				[
					'methods'             => WP_REST_Server::EDITABLE,
					'callback'            => [ $this, 'save_graph' ],
					'permission_callback' => [ $this, 'can_manage' ],
					'args'                => Schema\FormSchema::id_arg(),
				],
			]
		);
		$window_arg = [
			'type'              => 'string',
			'required'          => true,
			'sanitize_callback' => 'sanitize_key',
		];
		register_rest_route(
			RestController::NAMESPACE,
			'/forms/(?P<id>[\d]+)/lock',
			[
				[
					'methods'             => WP_REST_Server::CREATABLE,
					'callback'            => [ $this, 'hold_lock' ],
					'permission_callback' => [ $this, 'can_manage' ],
					'args'                => Schema\FormSchema::id_arg() + [
						'window'   => $window_arg,
						'dirty'    => [
							'type'    => 'boolean',
							'default' => false,
						],
						'takeover' => [
							'type'    => 'boolean',
							'default' => false,
						],
						'left'     => [
							'type'    => 'string',
							'default' => '',
						],
					],
				],
				[
					'methods'             => WP_REST_Server::DELETABLE,
					'callback'            => [ $this, 'release_lock' ],
					'permission_callback' => [ $this, 'can_manage' ],
					'args'                => Schema\FormSchema::id_arg() + [ 'window' => $window_arg ],
				],
			]
		);
	}
	public function can_manage( WP_REST_Request $request ): bool {
		unset( $request );
		return current_user_can( 'manage_woocommerce' );
	}
	public function get_graph( WP_REST_Request $request ) {
		$graph = $this->read_graph( (int) $request->get_param( 'id' ) );
		if ( is_wp_error( $graph ) ) {
			return $graph;
		}
		return new WP_REST_Response( $graph, 200 );
	}
	public function save_graph( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		$before = $this->read_graph( $form_id );
		if ( is_wp_error( $before ) ) {
			return $before;
		}
		$saved = self::plain( $before );
		$plan = GraphPlan::build(
			$request->get_json_params(),
			$saved['fields'],
			$saved['steps']
		);
		if ( null !== $plan->error ) {
			return new WP_Error(
				$plan->error['code'],
				$plan->error['message'],
				[
					'status' => $plan->error['status'],
					'ref'    => $plan->error['ref'],
				]
			);
		}
		$window = sanitize_key( $plan->window );
		if ( '' === $window ) {
			return new WP_Error(
				'blakol_cfw_graph_incomplete',
				__( 'The FORM could not be saved: what the builder sent is incomplete. Reload the page and try again.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$claim = $this->lock->claim( $form_id, get_current_user_id(), $window, true, false );
		if ( ! $claim['held'] && null !== $claim['holder'] ) {
			$holder = $this->lock->describe( $claim['holder'] );
			return new WP_Error(
				'blakol_cfw_form_locked',
				$holder['self']
					? __( 'This FORM is open for editing in another window of yours. Nothing was saved from this window.', 'blakol-configurator' )
					: sprintf(
						/* translators: %s: the name of the user editing the FORM. */
						__( '%s is editing this FORM now. Nothing was saved from this window.', 'blakol-configurator' ),
						$holder['name']
					),
				[
					'status' => 409,
					'holder' => $holder,
				]
			);
		}
		$id_map = $this->apply( $form_id, $plan, $saved['form'] );
		if ( is_wp_error( $id_map ) ) {
			return $id_map;
		}
		$after = $this->read_graph( $form_id );
		if ( is_wp_error( $after ) ) {
			return $after;
		}
		$after['idMap'] = (object) $id_map;
		return new WP_REST_Response( $after, 200 );
	}
	public function hold_lock( WP_REST_Request $request ) {
		$form_id = (int) $request->get_param( 'id' );
		$window  = (string) $request->get_param( 'window' );
		if ( null === $this->forms->find( $form_id ) ) {
			return $this->not_found();
		}
		if ( '' === $window ) {
			return new WP_Error(
				'blakol_cfw_lock_window_required',
				__( 'The builder window is not identified.', 'blakol-configurator' ),
				[ 'status' => 400 ]
			);
		}
		$claim = $this->lock->claim(
			$form_id,
			get_current_user_id(),
			$window,
			(bool) $request->get_param( 'dirty' ),
			(bool) $request->get_param( 'takeover' ),
			FormLock::left_windows( $request->get_param( 'left' ) )
		);
		return new WP_REST_Response(
			[
				'held'   => $claim['held'],
				'holder' => null === $claim['holder'] ? null : $this->lock->describe( $claim['holder'] ),
				'window' => $this->lock->window_seconds(),
			],
			200
		);
	}
	public function release_lock( WP_REST_Request $request ): WP_REST_Response {
		$released = $this->lock->release(
			(int) $request->get_param( 'id' ),
			(string) $request->get_param( 'window' )
		);
		return new WP_REST_Response( [ 'released' => $released ], 200 );
	}
	private function apply( int $form_id, GraphPlan $plan, array $saved_form ) {
		global $wpdb;
		// phpcs:disable WordPress.DB.DirectDatabaseQuery -- transaction control; there is no WordPress API for it, and nothing to cache.
		if ( false === $wpdb->query( 'START TRANSACTION' ) ) {
			return $this->nothing_saved( $this->database_error() );
		}
		Cache::hold( true );
		RestController::hold_form_saved();
		$id_map = [];
		try {
			$error = $this->run( $form_id, $plan, $id_map );
		} catch ( \Throwable $e ) {
			$error = $this->database_error();
		}
		$committed = null === $error && false !== $wpdb->query( 'COMMIT' );
		if ( ! $committed ) {
			$wpdb->query( 'ROLLBACK' );
		}
		// phpcs:enable WordPress.DB.DirectDatabaseQuery
		Cache::hold( false );
		$this->forget_cached( $form_id, $saved_form );
		RestController::release_form_saved( $committed );
		if ( ! $committed ) {
			return $this->nothing_saved( $error ?? $this->database_error() );
		}
		return $id_map;
	}
	private function run( int $form_id, GraphPlan $plan, array &$id_map ): ?WP_Error {
		foreach ( $plan->delete_field_ids as $field_id ) {
			$result = $this->dispatch( 'DELETE', "/fields/{$field_id}" );
			if ( is_wp_error( $result ) && 404 !== self::status_of( $result ) ) {
				return $result;
			}
		}
		foreach ( $plan->delete_step_ids as $step_id ) {
			$result = $this->dispatch( 'DELETE', "/steps/{$step_id}" );
			if ( is_wp_error( $result ) && 404 !== self::status_of( $result ) ) {
				return $result;
			}
		}
		$step_ids = [];
		foreach ( $plan->steps as $step ) {
			$result = null === $step['id']
				? $this->dispatch( 'POST', "/forms/{$form_id}/steps", $step['body'] )
				: $this->dispatch( 'PUT', "/steps/{$step['id']}", $step['body'] );
			if ( is_wp_error( $result ) ) {
				return $this->about( $result, __( 'Step', 'blakol-configurator' ), (string) ( $step['body']['title'] ?? '' ) );
			}
			$step_ids[ $step['ref'] ] = null === $step['id'] ? (int) ( $result['id'] ?? 0 ) : (int) $step['id'];
			if ( null === $step['id'] ) {
				$id_map[ $step['ref'] ] = $step_ids[ $step['ref'] ];
			}
		}
		foreach ( $plan->fields as $field ) {
			if ( $field['renamed'] ) {
				$result = $this->dispatch( 'PUT', "/fields/{$field['id']}", [ 'key' => GraphPlan::TEMP_KEY_PREFIX . $field['id'] ] );
				if ( is_wp_error( $result ) ) {
					return $this->about( $result, __( 'Field', 'blakol-configurator' ), $field['key'] );
				}
			}
		}
		$field_ids = [];
		foreach ( $plan->field_write_order as $index ) {
			$field = $plan->fields[ $index ];
			$body  = $field['body'];
			$body['step_id']         = null === $field['step_ref'] ? null : ( $step_ids[ $field['step_ref'] ] ?? null );
			$body['parent_field_id'] = null === $field['parent_ref'] ? null : ( $field_ids[ $field['parent_ref'] ] ?? null );
			$result = null === $field['id']
				? $this->dispatch( 'POST', "/forms/{$form_id}/fields", $body )
				: $this->dispatch( 'PUT', "/fields/{$field['id']}", $body );
			if ( is_wp_error( $result ) ) {
				return $this->about( $result, __( 'Field', 'blakol-configurator' ), $field['key'] );
			}
			$field_ids[ $field['ref'] ] = null === $field['id'] ? (int) ( $result['id'] ?? 0 ) : (int) $field['id'];
			if ( null === $field['id'] ) {
				$id_map[ $field['ref'] ] = $field_ids[ $field['ref'] ];
			}
		}
		foreach ( $plan->fields as $field ) {
			if ( ! $field['write_conditions'] ) {
				continue;
			}
			$result = $this->dispatch( 'PUT', "/fields/{$field_ids[ $field['ref'] ]}", [ 'conditions' => $field['conditions'] ] );
			if ( is_wp_error( $result ) ) {
				return $this->about( $result, __( 'Field', 'blakol-configurator' ), $field['key'] );
			}
		}
		foreach ( $plan->steps as $step ) {
			if ( ! $step['write_branching'] ) {
				continue;
			}
			$result = $this->dispatch( 'PUT', "/steps/{$step_ids[ $step['ref'] ]}", [ 'branching_rules' => $step['branching'] ] );
			if ( is_wp_error( $result ) ) {
				return $this->about( $result, __( 'Step', 'blakol-configurator' ), (string) ( $step['body']['title'] ?? '' ) );
			}
		}
		$form_body = $plan->form;
		if ( is_array( $form_body['settings'] ?? null ) && array_key_exists( 'canvas_positions', $form_body['settings'] ) ) {
			$form_body['settings']['canvas_positions'] = (object) GraphPlan::remap_positions(
				$form_body['settings']['canvas_positions'],
				$step_ids
			);
		}
		$result = $this->dispatch( 'PUT', "/forms/{$form_id}", $form_body );
		return is_wp_error( $result ) ? $result : null;
	}
	private function dispatch( string $method, string $path, ?array $body = null ) {
		$request = new WP_REST_Request( $method, '/' . RestController::NAMESPACE . $path );
		if ( null !== $body ) {
			$request->set_header( 'Content-Type', 'application/json' );
			$request->set_body( (string) wp_json_encode( $body ) );
		}
		$response = rest_do_request( $request );
		if ( $response->is_error() ) {
			return $response->as_error();
		}
		return $response->get_data();
	}
	private function read_graph( int $form_id ) {
		$form = $this->dispatch( 'GET', "/forms/{$form_id}" );
		if ( is_wp_error( $form ) ) {
			return $form;
		}
		$steps = $this->dispatch( 'GET', "/forms/{$form_id}/steps" );
		if ( is_wp_error( $steps ) ) {
			return $steps;
		}
		$fields = $this->dispatch( 'GET', "/forms/{$form_id}/fields" );
		if ( is_wp_error( $fields ) ) {
			return $fields;
		}
		return [
			'form'   => $form,
			'steps'  => $steps,
			'fields' => $fields,
		];
	}
	private function forget_cached( int $form_id, array $saved_form ): void {
		$this->cache->forget( "form:{$form_id}" );
		$slugs = [ (string) ( $saved_form['slug'] ?? '' ) ];
		$uuids = [ (string) ( $saved_form['uuid'] ?? '' ) ];
		$form  = $this->forms->find( $form_id );
		if ( null !== $form ) {
			$slugs[] = $form->slug();
			$uuids[] = $form->uuid();
		}
		foreach ( array_unique( array_filter( $slugs ) ) as $slug ) {
			$this->cache->forget( "form:slug:{$slug}" );
		}
		foreach ( array_unique( array_filter( $uuids ) ) as $uuid ) {
			$this->cache->forget( "form:uuid:{$uuid}" );
		}
	}
	private function about( WP_Error $error, string $what, string $name ): WP_Error {
		if ( '' === $name || 'blakol_cfw_condition_invalid' === $error->get_error_code() ) {
			return $error;
		}
		return new WP_Error(
			$error->get_error_code(),
			sprintf(
				/* translators: 1: "Step" or "Field", 2: its title or key, 3: what is wrong. */
				__( '%1$s “%2$s”: %3$s', 'blakol-configurator' ),
				$what,
				$name,
				$error->get_error_message()
			),
			$error->get_error_data()
		);
	}
	private function nothing_saved( WP_Error $error ): WP_Error {
		return new WP_Error(
			$error->get_error_code(),
			$error->get_error_message() . ' ' . __( 'Nothing was saved: your changes are still in the builder, so you can fix this and save again.', 'blakol-configurator' ),
			$error->get_error_data()
		);
	}
	private function database_error(): WP_Error {
		return new WP_Error(
			'blakol_cfw_graph_failed',
			__( 'The FORM could not be saved: the database reported an error.', 'blakol-configurator' ),
			[ 'status' => 500 ]
		);
	}
	private function not_found(): WP_Error {
		return new WP_Error(
			'blakol_cfw_form_not_found',
			__( 'FORM not found.', 'blakol-configurator' ),
			[ 'status' => 404 ]
		);
	}
	private static function status_of( WP_Error $error ): int {
		$data = $error->get_error_data();
		return is_array( $data ) && isset( $data['status'] ) ? (int) $data['status'] : 500;
	}
	private static function plain( $data ): array {
		$decoded = json_decode( (string) wp_json_encode( $data ), true );
		return is_array( $decoded ) ? $decoded : [];
	}
}
